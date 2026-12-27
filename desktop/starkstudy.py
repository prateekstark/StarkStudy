#!/usr/bin/python3
"""StarkStudy for Ubuntu.

Normal run: the web build in a window, with a button that starts a locked session.
With --locked: the same app inside cage on its own virtual terminal, where nothing else can be
reached until the time is up. starkstudy-lock@.service starts it that way.
"""
import argparse
import functools
import http.server
import json
import os
import pathlib
import subprocess
import sys
import threading
import time

# A system service has no session bus address of its own; use the user's, so settings are shared.
os.environ.setdefault('DBUS_SESSION_BUS_ADDRESS', f'unix:path=/run/user/{os.getuid()}/bus')

import gi

gi.require_version('Gdk', '3.0')
gi.require_version('Gtk', '3.0')
gi.require_version('WebKit2', '4.1')
from gi.repository import Gdk, Gio, GLib, Gtk, WebKit2  # noqa: E402

WEB = pathlib.Path(os.environ.get('STARKSTUDY_WEB', '/usr/share/starkstudy/web'))
# Saved progress belongs to this address, so the port must never change.
PORT = 47823
ORIGIN = f'http://127.0.0.1:{PORT}'
DATA = pathlib.Path(GLib.get_user_data_dir()) / 'starkstudy'
STATE = pathlib.Path(GLib.get_user_state_dir()) / 'starkstudy'
REQUEST = STATE / 'lock.json'
BANNERS = STATE / 'banners-were-on'
LENGTHS = [25, 50, 90, 120, 180]
MAX_MINUTES = 180
SENTENCE = 'I am choosing to stop studying before my time is up'


class Pages(http.server.SimpleHTTPRequestHandler):
    """Static files; any other path is a screen inside the app."""

    def send_head(self):
        path = pathlib.Path(self.translate_path(self.path))
        if not path.is_file():
            if path.suffix:
                self.send_error(404)
                return None
            self.path = '/index.html'
        return super().send_head()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def log_message(self, *args):
        pass


def serve():
    """Starts the local server. The previous window may still be closing, so keep trying briefly."""
    handler = functools.partial(Pages, directory=str(WEB))
    for attempt in range(20):
        try:
            server = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), handler)
            break
        except OSError:
            if attempt == 19:
                raise
            time.sleep(0.5)
    threading.Thread(target=server.serve_forever, daemon=True).start()


def quiet_desktop():
    """Turns desktop notification banners (and their sounds) off for the locked session."""
    settings = Gio.Settings.new('org.gnome.desktop.notifications')
    if settings.get_boolean('show-banners'):
        BANNERS.touch()
        settings.set_boolean('show-banners', False)
        Gio.Settings.sync()


def restore_desktop():
    if BANNERS.exists():
        Gio.Settings.new('org.gnome.desktop.notifications').set_boolean('show-banners', True)
        Gio.Settings.sync()
        BANNERS.unlink()


def requested_end():
    """When the locked session ends; a missing, stale or odd request ends it at once."""
    try:
        end = float(json.loads(REQUEST.read_text())['end'])
    except (OSError, ValueError, KeyError, TypeError):
        return 0
    return min(end, time.time() + MAX_MINUTES * 60)


class Window(Gtk.Window):
    def __init__(self, end):
        super().__init__(title='StarkStudy')
        self.locked = end is not None
        self.set_default_size(1100, 800)
        self.set_icon_name('starkstudy')
        self.connect('destroy', Gtk.main_quit)

        box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL)
        self.add(box)
        if self.locked:
            # Monotonic, so changing the clock does not change the session.
            self.end = time.monotonic() + end - time.time()
            box.pack_start(self.lock_bar(), False, False, 0)
            # cage fills the screen by itself, and crashes if asked for full screen this early.
            self.set_decorated(False)
        else:
            self.set_titlebar(self.header())
        box.pack_start(self.web_view(), True, True, 0)

    def web_view(self):
        store = WebKit2.WebsiteDataManager(
            base_data_directory=str(DATA), base_cache_directory=str(pathlib.Path(GLib.get_user_cache_dir()) / 'starkstudy')
        )
        context = WebKit2.WebContext.new_with_website_data_manager(store)
        context.connect('download-started', self.on_download)
        view = WebKit2.WebView.new_with_context(context)
        view.connect('context-menu', lambda *_: True)
        view.connect('decide-policy', self.on_navigate)
        view.connect('web-process-terminated', lambda v, _reason: v.reload())
        if self.locked:
            view.connect('run-file-chooser', self.on_file_chooser)
        view.load_uri(ORIGIN + '/')
        return view

    def on_navigate(self, _view, decision, kind):
        if kind == WebKit2.PolicyDecisionType.RESPONSE:
            return False
        uri = decision.get_navigation_action().get_request().get_uri()
        if uri.startswith((ORIGIN + '/', 'blob:' + ORIGIN, 'about:')):
            return False
        decision.ignore()
        if not self.locked and uri.startswith('https://'):
            Gtk.show_uri_on_window(self, uri, Gdk.CURRENT_TIME)
        return True

    def on_file_chooser(self, _view, request):
        request.cancel()
        return True

    def on_download(self, _context, download):
        download.connect('decide-destination', self.on_destination)

    def on_destination(self, download, name):
        folder = GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DOWNLOAD) or str(pathlib.Path.home())
        download.set_allow_overwrite(True)
        download.set_destination(GLib.filename_to_uri(os.path.join(folder, os.path.basename(name)), None))
        return True

    def header(self):
        bar = Gtk.HeaderBar(show_close_button=True, title='StarkStudy')
        button = Gtk.MenuButton(label='Lock me in')
        menu = Gtk.Menu()
        for minutes in LENGTHS:
            item = Gtk.MenuItem(label=f'{minutes} minutes')
            item.connect('activate', lambda _i, m=minutes: self.lock(m))
            menu.append(item)
        menu.show_all()
        button.set_popup(menu)
        bar.pack_end(button)
        return bar

    def lock(self, minutes):
        ask = Gtk.MessageDialog(
            transient_for=self,
            modal=True,
            message_type=Gtk.MessageType.QUESTION,
            buttons=Gtk.ButtonsType.OK_CANCEL,
            text=f'Lock this computer to StarkStudy for {minutes} minutes?',
            secondary_text='You will not be able to reach any other app, window or notification. '
            'Your open work stays as it is. To leave early you have to type a sentence.',
        )
        answer = ask.run()
        ask.destroy()
        if answer != Gtk.ResponseType.OK:
            return
        STATE.mkdir(parents=True, exist_ok=True)
        REQUEST.write_text(json.dumps({'end': time.time() + minutes * 60}))
        unit = f'starkstudy-lock@{GLib.get_user_name()}.service'
        done = subprocess.run(
            ['systemctl', 'start', '--no-block', '--no-ask-password', unit], capture_output=True, text=True
        )
        if done.returncode:
            REQUEST.unlink()
            fail = Gtk.MessageDialog(
                transient_for=self,
                modal=True,
                message_type=Gtk.MessageType.ERROR,
                buttons=Gtk.ButtonsType.CLOSE,
                text='The locked session did not start.',
                secondary_text=done.stderr.strip(),
            )
            fail.run()
            fail.destroy()
            return
        # The locked copy needs the port and the saved progress to itself.
        self.destroy()

    def lock_bar(self):
        bar = Gtk.Box(spacing=12, margin=6)
        self.clock = Gtk.Label()
        self.entry = Gtk.Entry(placeholder_text=f'Type: {SENTENCE}', no_show_all=True)
        self.entry.connect('changed', self.on_typed)
        # Pasting would make leaving too easy.
        self.entry.connect('paste-clipboard', lambda e: e.stop_emission_by_name('paste-clipboard'))
        leave = Gtk.Button(label='Leave early', relief=Gtk.ReliefStyle.NONE)
        leave.connect('clicked', self.on_leave)
        bar.pack_start(self.clock, False, False, 0)
        bar.pack_end(leave, False, False, 0)
        bar.pack_end(self.entry, True, True, 0)
        self.tick()
        GLib.timeout_add_seconds(1, self.tick)
        return bar

    def on_leave(self, _button):
        self.entry.set_visible(not self.entry.get_visible())
        self.entry.set_text('')
        if self.entry.get_visible():
            self.entry.grab_focus()

    def on_typed(self, entry):
        if entry.get_text().strip().rstrip('.').lower() == SENTENCE.lower():
            self.finish()

    def tick(self):
        left = int(self.end - time.monotonic())
        if left <= 0:
            self.finish()
            return False
        hours, rest = divmod(left, 3600)
        self.clock.set_text(f'Locked in: {hours}:{rest // 60:02}:{rest % 60:02} left')
        return True

    def finish(self):
        # Let the page save its last change first; it writes 300 ms after each one.
        GLib.timeout_add(800, Gtk.main_quit)


def main():
    parser = argparse.ArgumentParser(prog='starkstudy')
    parser.add_argument('--locked', action='store_true', help=argparse.SUPPRESS)
    parser.add_argument('--restore', action='store_true', help=argparse.SUPPRESS)
    args = parser.parse_args()
    STATE.mkdir(parents=True, exist_ok=True)
    GLib.set_prgname('starkstudy')

    if args.restore:
        restore_desktop()
        return
    end = None
    if args.locked:
        end = requested_end()
        REQUEST.unlink(missing_ok=True)
        if end <= time.time():
            sys.exit('No locked session was asked for.')
        quiet_desktop()
    else:
        # Repairs the setting if a locked session was cut off, for example by a power cut.
        restore_desktop()
    try:
        serve()
    except OSError:
        sys.exit('StarkStudy is already open.')
    Window(end).show_all()
    Gtk.main()


if __name__ == '__main__':
    main()
