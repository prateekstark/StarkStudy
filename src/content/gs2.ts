import type { Card, Folder, SubjectId } from '@/types';

/**
 * Archived GS2 supplement cards (governance, social justice, IR, and constitutional quick refs).
 * Compiled into `content/pack.json` by `scripts/build-pack.mjs`.
 */

interface SeedCard {
  f: string; // folder key
  q: string;
  a: string;
  tag?: string;
}

const GS2_FOLDERS: Array<[string, string, string | null]> = [
  // [key, name, parentKey]
  ['pol', 'Polity & Constitution', null],
  ['pol-fr', 'Federalism & Devolution', 'pol'],
  ['pol-par', 'Parliament & Legislature', 'pol'],
  ['pol-jud', 'Judiciary & Rights', 'pol'],
  ['gov', 'Governance & Institutions', null],
  ['gov-pol', 'Policy & Implementation', 'gov'],
  ['gov-cso', 'Civil Society & SHGs', 'gov'],
  ['sj', 'Social Justice & Welfare', null],
  ['sj-ed', 'Education & Health', 'sj'],
  ['sj-vul', 'Vulnerable Sections', 'sj'],
  ['ir', 'International Relations', null],
  ['ir-ind', 'India & Neighbourhood', 'ir'],
  ['ir-glo', 'Groupings & Global Governance', 'ir'],
];

const CARDS: SeedCard[] = [
  // Federalism
  { f: 'pol-fr', q: 'Which Article says India is a "Union of States" and why Union, not Federation?', a: 'Article 1. "Union" because the territory is not formed by agreement among sovereign states and no state has the right to secede.', tag: 'Art 1' },
  { f: 'pol-fr', q: 'Which Article empowers Parliament to create new states, and under what procedure?', a: 'Article 2 & 3 — by a simple majority in Parliament, with the President recommending the Bill and the affected state\'s views sought (not binding).', tag: 'Art 2–3' },
  { f: 'pol-fr', q: 'What is the Seventh Schedule and how many subjects does each list hold?', a: 'It distributes legislative power: Union List (~100 subjects), State List (~61), Concurrent List (~52). 42nd Amendment moved 5 subjects to Concurrent.', tag: '7th Schedule' },
  { f: 'pol-fr', q: 'Article 356 — President\'s Rule: ground, duration and the S.R. Bommai safeguard.', a: 'Failure of constitutional machinery in a state. Max 3 years with periodic parliamentary approval. Bommai (1994): judicial review applies; floor test, not Governor\'s report alone, decides majority.', tag: 'Art 356' },
  { f: 'pol-fr', q: 'What does Article 263 provide and what does the Inter-State Council actually do?', a: 'It empowers the President to establish an Inter-State Council for centre-state and inter-state coordination. Established 1990 on Sarkaria recommendation; meets irregularly.', tag: 'Art 263' },
  { f: 'pol-fr', q: 'What is Article 131 and why is the Kerala lawsuit against CAA important?', a: 'Article 131 gives the Supreme Court original jurisdiction in centre-state disputes. States challenging central laws raises the question of whether they can sue under it (State of MP v. UOI, 1956 said no for political questions).', tag: 'Art 131' },
  { f: 'pol-fr', q: 'Local government: which Articles after 73rd/74th Amendments, and what did they add?', a: 'Part IX (Panchayats, Art 243–243O) and IX-A (Municipalities). Added three-tier structure, State Election Commission, State Finance Commission, and 1/3rd reservation for women.', tag: 'Art 243' },
  { f: 'pol-fr', q: 'Which Article deals with grants-in-aid to states and what is the distinction in 275 vs 282?', a: 'Art 275: statutory, charged on Consolidated Fund, on Finance Commission recommendation. Art 282: discretionary grants — used for centrally sponsored schemes; criticised for bypassing federal balance.', tag: 'Art 275/282' },
  // Parliament
  { f: 'pol-par', q: 'What is an Ordinance under Article 123 and its limits as per DC Wadhwa & Krishna Kumar Singh?', a: 'President legislates when both Houses are not in session; must be laid before Parliament. DC Wadhwa: re-promulgation is unconstitutional. Krishna Kumar Singh (2017): ordinances are temporary and cannot be a parallel law-making power.', tag: 'Art 123' },
  { f: 'pol-par', q: 'Money Bill under Article 110 — what did Aadhaar (Puttaswamy 2018) settle?', a: 'Only matters in Art 110(1) can be a Money Bill; the Speaker\'s decision is reviewable by courts. Rajya Sabha has no amend power on Money Bills, so misuse short-circuits bicameralism.', tag: 'Art 110' },
  { f: 'pol-par', q: 'Anti-defection: which Schedule, when does disqualification apply, and what is the 91st Amendment?', a: 'Tenth Schedule. Disqualification for voluntarily giving up membership or voting against the whip (2/3 split exemption removed). 91st Amendment (2003) barred defectors from ministerial posts and deleted the split provision.', tag: '10th Schedule' },
  { f: 'pol-par', q: 'What is a Joint Sitting under Article 108 and how many times has it been used?', a: 'For ordinary Bills deadlocked between Houses — presided by the Speaker. Used thrice: Dowry Prohibition (1961), Banking Service Commission (1978), POTA (2002).', tag: 'Art 108' },
  { f: 'pol-par', q: 'Which body recommends MP/MLA salaries and which Finance Commission duties touch local bodies?', a: 'Finance Commission under Art 280 recommends measures to augment Panchayat/Municipality funds (Art 280(3)(bb)/(c)); salaries are set by Parliament/state legislature by law.', tag: 'Art 280' },
  // Judiciary & rights
  { f: 'pol-jud', q: 'Basic Structure doctrine — origin case and the elements most often invoked.', a: 'Kesavananda Bharati (1973). Parliament cannot amend the basic structure: supremacy of Constitution, secularism, federalism, judicial review, separation of powers, free and fair elections.', tag: 'Kesavananda' },
  { f: 'pol-jud', q: 'Article 21 after Puttaswamy — name three rights read into it.', a: 'Right to privacy (2017), right against climate-change harms (Ranjitsinh, 2024), right to health, shelter, speedy trial, clean environment — due process for life and liberty.', tag: 'Art 21' },
  { f: 'pol-jud', q: 'What is the collegium system and which cases created it?', a: 'Judges appointing judges via CJI + 4 senior-most judges. Created in Second Judges (1993), clarified in Third (1998); NJAC struck down in Fourth Judges (2015) for violating judicial independence.', tag: 'Collegium' },
  { f: 'pol-jud', q: 'Article 142 — "complete justice": cite its constructive and controversial uses.', a: 'Constructive: Bhopal gas settlement, Union Carbide; clean-up of Delhi buses. Controversial: reverse allocations, perpetual injunctions — criticism of judicial overreach.', tag: 'Art 142' },
  { f: 'pol-jud', q: 'PIL — origin, and what the doctrine of locus standi relaxed.', a: 'Any public-spirited person may move the court on behalf of those unable to (Hussainara Khatoon, S.P. Gupta). Criticism: frivolous litigation, political PILs, clogged dockets.', tag: 'PIL' },
  { f: 'pol-jud', q: 'What did Vishaka v. State of Rajasthan establish and under which power?', a: 'Guidelines against sexual harassment at the workplace under Art 15/21 read with international law (CEDAW) until legislation — later codified as the 2013 POSH Act.', tag: 'Vishaka' },
  // Governance
  { f: 'gov-pol', q: 'RTI Act 2005 — which sections deal with information commissions and exemptions?', a: 'Sections 12/15 set up Central/State Information Commissions; Section 8 lists exemptions (sovereignty, cabinet papers, personal info). DPDP Act 2023 amendment to 8(1)(j) drew criticism.', tag: 'RTI' },
  { f: 'gov-pol', q: 'What is e-governance and which services do UMANG, DigiLocker and e-Sanjeevani provide?', a: 'Delivery of public services through digital channels for transparency and access. UMANG: 2,000+ govt services; DigiLocker: document wallet; e-Sanjeevani: telemedicine.', tag: 'e-gov' },
  { f: 'gov-pol', q: 'Lokpal and Lokayukta Act 2013 — structure and one known gap.', a: 'Lokpal: Chairperson + up to 8 members; covers PM with safeguards. Gap: no dedicated prosecution wing for years; appointments delayed (first Lokpal 2019).', tag: 'Lokpal' },
  { f: 'gov-pol', q: 'Citizen\'s Charter — origin, Indian status, and the Sevottam model.', a: 'Origin: UK 1991. India: departmental charters, no statutory backing. Sevottam: 7-step model — citizen focus, service delivery, grievance redress.', tag: 'Sevottam' },
  { f: 'gov-pol', q: 'What does the DPDP Act 2023 provide and what powers does it give the Data Protection Board?', a: 'Consent-based processing, data fiduciary duties, rights to correction/erasure, penalties up to ₹250 crore. Board is government-appointed — independence concerns.', tag: 'DPDP' },
  { f: 'gov-cso', q: 'SHGs and the NRLM — scale and the "one district one product" link.', a: 'Day-NRLM organises poor women into SHGs for credit and livelihoods; ~9 crore women covered. Lakhpati Didi target: 3 crore women earning ₹1 lakh+/yr.', tag: 'NRLM' },
  { f: 'gov-cso', q: 'FCRA 2010 as amended — what restrictions apply to NGOs, and the 2024 MHA relaxation?', a: '20% of foreign funds for administrative expenses; registration renewal every 5 years. 2024: life-membership fee changes and easier opening of offices.', tag: 'FCRA' },
  { f: 'gov-cso', q: 'What is social audit and which Act mandates it for MGNREGA?', a: 'Community verification of works and payments — Section 17, MGNREGA 2005. Weak enforcement: few states hold regular gram sabha audits.', tag: 'Sec 17' },
  // Social justice
  { f: 'sj-ed', q: 'RTE Act 2009 — which Article makes elementary education a right, and the 25% clause?', a: 'Article 21A (86th Amendment). Private schools reserve 25% entry-level seats for disadvantaged children.', tag: 'Art 21A' },
  { f: 'sj-ed', q: 'NEP 2020 — the 5+3+3+4 structure and the 6% GDP target.', a: 'Replaces 10+2 with 5+3+3+4 covering ages 3–18; foundational literacy by grade 3; public education spending target 6% of GDP (current ~4.6%).', tag: 'NEP 2020' },
  { f: 'sj-ed', q: 'Which National Health Mission components run in rural and urban areas and what is Ayushman Bharat\'s twin pillar?', a: 'NHM covers villages; NUHM urban slums. Ayushman Bharat: HWC/AB-HWC (now Ayushman Arogya Mandir) + PM-JAY cover of ₹5 lakh/family/year.', tag: 'AB-PMJAY' },
  { f: 'sj-ed', q: 'What does NFSA 2013 guarantee and to whom (which categories)?', a: '5 kg/person/month subsidised grain to priority households; 35 kg/household to AAY; free meals for under-6 and pregnant women, and midday meals for 6–14.', tag: 'NFSA' },
  { f: 'sj-vul', q: 'Which Articles provide for SC/ST and OBC reservation, and the 103rd Amendment?', a: 'Art 15(4), 16(4): special provisions. 103rd (EWS, 2019): 10% for economically weaker sections — upheld in Janhit Abhiyan (2022).', tag: 'EWS' },
  { f: 'sj-vul', q: 'What is Article 338 and what does the National Commission for Scheduled Castes do?', a: 'Constitutional body to investigate safeguards for SCs; similar NCST under 338A; NCBC became constitutional (Art 338B) via 102nd Amendment.', tag: 'Art 338' },
  { f: 'sj-vul', q: 'POSH Act 2013 — internal committee threshold and time limit for complaints.', a: 'IC mandatory where 10+ employees; complaint within 3 months (extendable 3 more); 90-day inquiry timeline.', tag: 'POSH' },
  { f: 'sj-vul', q: 'What does the Transgender Persons Act 2019 provide and its main criticism?', a: 'Self-perceived identity via district magistrate certificate; prohibits discrimination; National Council. Criticism: certification requirement undermines self-identification; no reservations.', tag: 'Trans Act' },
  { f: 'sj-vul', q: 'Which Article protects religious minorities\' educational rights and what is TMA Pai (2002)?', a: 'Art 29–30. TMA Pai: minority status is state/unit-level; non-minority institutions have Art 19(1)(g) rights subject to regulation.', tag: 'Art 30' },
  // IR — neighbourhood
  { f: 'ir-ind', q: 'What is the Indus Waters Treaty and what did India do after Pahalgam 2025?', a: '1960 World Bank-brokered treaty: Indus system to Pakistan (western rivers), India keeps eastern rivers. After the April 2025 attack India held it "in abeyance".', tag: 'IWT' },
  { f: 'ir-ind', q: 'Shaksgam valley, Sir Creek and the Siliguri Corridor — one line each.', a: 'Shaksgam: Pakistan-ceded to China (1963). Sir Creek: tidal marsh dispute on Gujarat-Sindh coast. Siliguri: 22-km "Chicken\'s Neck" linking northeast to India.', tag: 'Borders' },
  { f: 'ir-ind', q: 'What is the India–Sri Lanka situation around Katchatheevu and the fisheries line?', a: '1974/76 agreements settled the maritime boundary; Katchatheevu went to Sri Lanka. Tamil Nadu seeks restoration of fishing rights; ICC arbitration debate (2025).', tag: 'Sri Lanka' },
  { f: 'ir-ind', q: 'BIMSTEC — members, charter and 2024 summit outcome.', a: 'Bay of Bengal grouping: India, Bangladesh, Bhutan, Myanmar, Nepal, Sri Lanka, Thailand. Charter 2014; Bangkok 2024 summit adopted a programme of action; secretariat in Dhaka.', tag: 'BIMSTEC' },
  { f: 'ir-ind', q: 'What does India\'s "Act East" policy build on Look East, and which connectivity projects carry it?', a: 'Deeper economic-strategic engagement with ASEAN, Japan, Korea. Trilateral Highway (India-Myanmar-Thailand), BBIN motor vehicles agreement, Kaladan multimodal project.', tag: 'Act East' },
  { f: 'ir-ind', q: 'Operation Sindoor (May 2025) — what happened and the doctrine implication.', a: 'Precision strikes on nine terror-linked sites in Pakistan/PoK after Pahalgam; days of drone/missile exchanges, then ceasefire. Signalled a "new normal": strikes on non-state terror infrastructure without full war.', tag: 'Op Sindoor' },
  // IR — groupings
  { f: 'ir-glo', q: 'SCO — members, and India\'s position on BRI within it.', a: 'Shanghai Cooperation Organisation: China, Russia, India, Pakistan, Central Asian states, Iran, Belarus. India is the only member refusing to endorse BRI (sovereignty concern via C-PIC).', tag: 'SCO' },
  { f: 'ir-glo', q: 'Quad vs ASEAN centrality — what does India say about the two?', a: 'Quad (US, Japan, Australia, India) is a plurilateral for Indo-Pacific public goods (maritime security, vaccines, critical tech). India maintains ASEAN centrality — Quad complements, not replaces, ASEAN-led forums.', tag: 'Quad' },
  { f: 'ir-glo', q: 'What is the Global South pitch of G4 vs Coffee Club on UNSC reform?', a: 'G4 (India, Brazil, Germany, Japan) seek permanent seats. Coffee Club (Italy, Mexico, Pakistan etc.) prefer longer-term non-permanent seats and regional representation.', tag: 'G4' },
  { f: 'ir-glo', q: 'BRICS expansion 2024–25 — new members and the India angle.', a: 'Egypt, Ethiopia, Iran, UAE, Saudi Arabia invited; Indonesia joined 2025. India benefits from troika but resists dollar-alternative rhetoric to protect currency stability.', tag: 'BRICS' },
  { f: 'ir-glo', q: 'WTO — what is the Special and Differential Treatment dispute India leads?', a: 'Developed countries want S&D graduation for "advanced developing" economies; India insists S&D is a treaty right, citing Millennium Round language; farm subsidy caps (de minimis) remain the red line.', tag: 'WTO' },
  { f: 'ir-glo', q: 'Critical Minerals Partnership and India — which minerals and which blocs?', a: 'Lithium, cobalt, nickel, rare earths. India joined the Minerals Security Partnership (2023); Khanij Bidesh (KABIL) scouts assets in Argentina (lithium blocks, 2024) and Australia.', tag: 'Minerals' },
  { f: 'ir-glo', q: 'What is the India–Middle East–Europe Economic Corridor (IMEC) and its status post-Gaza war?', a: 'Announced at G20 Delhi 2023: rail+ship corridor UAE–Saudi–Jordan–Israel–Europe. MoU signed; progress slowed during the Gaza conflict, revived in 2025 discussions.', tag: 'IMEC' },
  { f: 'ir-glo', q: 'UNFCCC — what did the Loss and Damage Fund (COP28) operationalise and India\'s stance?', a: 'Fund for climate-vulnerable countries; pledged ~$700m initially. India stresses CBDR and per-capita emissions; net-zero 2070 pledge, 500 GW non-fossil by 2030.', tag: 'Climate' },
];

export function buildGs2(): { folders: Folder[]; cards: Card[] } {
  const folders: Folder[] = [];
  const byKey: Record<string, string> = {};
  const now = Date.now();
  for (const [key, name, parentKey] of GS2_FOLDERS) {
    const id = `gs2f-${key}`;
    byKey[key] = id;
    folders.push({ id, name, parentId: parentKey ? byKey[parentKey] : null, subject: 'GS2' as SubjectId, createdAt: now });
  }
  const cards: Card[] = CARDS.map((c, i) => ({
    id: `gs2c-${i + 1}`,
    folderId: byKey[c.f],
    q: c.q,
    a: c.a,
    tag: c.tag,
    source: 'user' as const,
    createdAt: now,
  }));
  return { folders, cards };
}
