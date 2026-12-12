// Admin > Organization Guide: the North Star House Overview & Organizational Guide as a scrollable, searchable page.
// The text below is the guide (edit it here to update the page). Sections marked "To be completed" are still blank in the
// printed guide. Search narrows the page to the sections that match and highlights the words.
const GOLD = '#886c44';
const SERIF = "'Cardo', Georgia, serif";

const TBD = { t: 'tbd' };
// Block types: p (paragraph, **bold** allowed), h (heading), ul / check (bullet or checkbox lists; an item can be {text, sub:[...]}),
// table, tbd (blank in the printed guide), note (italic), fields (a form's blanks), quote (letter text).
const GUIDE = [
  { id: 'overview', group: 'guide', title: 'Organization Overview', blocks: [
    { t: 'p', text: "The North Star Historic Conservancy is a nonprofit organization dedicated to the restoration, preservation, and community use of the North Star House, a historic 1905 estate designed by Julia Morgan in Grass Valley, California." },
    { t: 'p', text: "The Conservancy oversees the preservation, maintenance, and operation of the 14-acre property while providing opportunities for community engagement through historic tours, educational programming, arts and cultural experiences, community events, and private venue rentals. Revenue and philanthropic support sustain operations and ongoing restoration efforts." },
  ] },
  { id: 'mission', group: 'guide', title: 'Mission and Vision Statement', blocks: [
    { t: 'p', text: '**Mission:** To restore North Star House as a cultural gathering center, bringing the magic of the arts, theater, literature, history and music to generations of children, youth, and adults as well as providing a unique environment that nourishes the creative spirit.' },
    { t: 'p', text: "**Vision:** To restore the unique rural roots of Julia Morgan’s North Star House as a center for exchanging ideas, nurturing the arts and fostering learning.⟦Bylaws §3.3⟧" },
    { t: 'p', text: "**Purpose:** To preserve, restore and maintain the Julia Morgan-designed North Star House and its associated buildings and lands at North Star Mine, and to operate them as educational, historic, cultural, recreational and community assets for the people of California and the United States.⟦Bylaws §3.2⟧" },
  ] },
  { id: 'structure', group: 'guide', title: 'Organizational Structure', blocks: [
    { t: 'h', text: 'Board of Directors' },
    { t: 'p', text: "The North Star Historic Conservancy is governed by a working Board of Directors responsible for the organization’s strategic direction, financial oversight, governance, and long-term sustainability." },
    { t: 'p', text: "As a working Board, Directors take an active role in supporting the organization’s operations, restoration efforts, community programming, fundraising, and development. Each Board member also serves as a liaison to one or more standing committees, helping maintain communication between committees and the Board and ensuring that their work aligns with the organization’s mission, priorities, and policies." },
    { t: 'p', text: "While individual Board members have designated responsibilities, the Board collectively holds governing authority over the Conservancy." },
    { t: 'h', text: 'Board Roles & Responsibilities' },
    { t: 'brole', name: "President of the Board", icon: "briefcase", intro: ["The President provides leadership to the Board of Directors and helps ensure that the organization operates in accordance with its mission, strategic priorities, and governing policies."], sections: [{"label":"Key Responsibilities","body":[["Leads Board meetings and facilitates discussion and decision-making.","Provides leadership and direction in accordance with decisions made by the Board.","Calls special Board meetings when necessary.","Assumes the responsibilities of the Executive Director when no Executive Director has been appointed.","Appoints or removes additional officers when authorized by the Board.","Temporarily fills vacant officer positions for up to 60 days or until the next regular Board meeting."]]},{"label":"Authority & Oversight","body":["The President acts under the direction of the Board and oversees day-to-day operations when serving in the capacity of Executive Director. The President also countersigns checks, drafts, and financial notes issued by the Treasurer, unless otherwise determined by the Board.","The President may not simultaneously serve as Secretary or Treasurer."]},{"label":"Primary Point of Contact For","body":[["Organizational leadership and direction","Board meeting agendas and special meetings","Matters requiring Board consideration or approval","Operational concerns requiring executive oversight","Financial authorizations requiring the President’s signature"]]}], refs: "§7.2, §7.6, §9.1, §9.5, §9.6.1, §9.6.6, §9.7, §13.2" },
    { t: 'brole', name: "Vice President", icon: "users", intro: ["The Vice President supports the President and helps maintain continuity in organizational leadership when the President is unavailable."], sections: [{"label":"Key Responsibilities","body":[["Assumes the responsibilities of the President when the President is absent or unable to serve.","Presides over Board meetings in the President’s absence.","Carries out additional responsibilities assigned by the Board."]]},{"label":"Authority & Oversight","body":["When acting in place of the President, the Vice President assumes the same authority, responsibilities, and limitations associated with that position. Otherwise, the Vice President’s authority is determined by the Board."]},{"label":"Primary Point of Contact For","body":[["Matters normally handled by the President when the President is unavailable","Responsibilities and initiatives specifically assigned by the Board"]]}], refs: "§7.13, §9.6.2" },
    { t: 'brole', name: "Secretary", icon: "book", intro: ["The Secretary is responsible for maintaining the organization’s official records and ensuring that Board meetings, notices, and proceedings are properly documented."], sections: [{"label":"Key Responsibilities","body":[["Maintains the official minutes of Board meetings.","Issues notices for regular and special Board meetings.","Maintains and certifies the organization’s bylaws.","Ensures required governance records are maintained at the organization’s principal office.","Provides Directors with access to the bylaws and meeting minutes upon request.","Maintains the corporate seal, if applicable.","Receives formal written objections regarding insufficient meeting notice."]]},{"label":"Primary Point of Contact For","body":[["Board meeting notices and minutes","Bylaws and governance records","Official organizational documentation","Materials and correspondence for Board review","Requests for access to Board records"]]}], refs: "§7.10, §7.13, §9.6.3, §12.1" },
    { t: 'brole', name: "Treasurer", icon: "dollar", intro: ["The Treasurer oversees the Conservancy’s financial records and supports the Board in maintaining responsible financial management, accountability, and transparency."], sections: [{"label":"Key Responsibilities","body":[["Maintains accurate financial records and accounts.","Prepares and certifies financial statements required for organizational reporting.","Ensures organizational funds are deposited in financial institutions approved by the Board.","Processes authorized payments and disbursements.","Provides financial information and reports to the President and Board of Directors upon request.","Ensures financial records are available for inspection by Directors.","Obtains a financial bond if required by the Board."]]},{"label":"Authority & Oversight","body":["The Treasurer manages organizational funds in accordance with the direction and authorization of the Board. Checks, drafts, and financial notes are signed by the Treasurer and countersigned by the President unless the Board establishes an alternative procedure.","The Treasurer may not simultaneously serve as President."]},{"label":"Primary Point of Contact For","body":[["Organizational budgets and finances","Expense reimbursements","Payments and deposits","Financial statements and reporting","Financial record requests","Questions regarding organizational accounts"]]}], refs: "§9.1, §9.6.4, §9.6.4.3, §13.2" },
    { t: 'brole', name: "Immediate Past President", icon: "compass", intro: ["The Immediate Past President supports leadership transitions and provides institutional knowledge to help maintain continuity within the organization.","This position is held for one year following the completion of the individual’s presidency."], sections: [{"label":"Key Responsibilities","body":[["Supports the President during leadership transitions.","Assists with the succession of Board members and officers.","Provides historical context and insight into previous organizational decisions.","Chairs the Nominating Committee and supports the annual Board nomination process.","Serves as the Board’s Parliamentarian, providing guidance on meeting procedures.","Participates in Executive Committee meetings, subject to the approval of a majority of the Committee."]]},{"label":"Primary Point of Contact For","body":[["Board recruitment and nominations","Leadership succession and transitions","Organizational history and previous Board decisions","Parliamentary procedure and meeting protocols"]]}], refs: "§9.6.5" },
    { t: 'brole', name: "Board Member (Director)", icon: "star", intro: ["Each member of the Board of Directors shares responsibility for the governance, financial stewardship, and long-term success of the North Star Historic Conservancy.","As members of a working Board, Directors are expected to actively participate in organizational initiatives and contribute their time, knowledge, and expertise to support the Conservancy’s mission."], sections: [{"label":"Key Responsibilities","body":[["Participates in Board meetings, discussions, and organizational decision-making.","Helps establish organizational policies, priorities, and strategic direction.","Provides oversight of the organization’s finances, operations, and resources.","Serves as a liaison to assigned committees.","Supports communication and collaboration between committees and the Board.","Acts in the best interests of the Conservancy and upholds the organization’s mission.","Maintains accountability for organizational decisions and delegated responsibilities."]]},{"label":"Terms & Expectations","body":["Directors serve three-year terms and are not compensated for their Board service. Approved expenses incurred on behalf of the organization may be reimbursed.","Regular attendance at Board meetings is expected. A Director’s position may be declared vacant after five missed Board meetings within a calendar year.","Directors have the right to inspect organizational books, records, and property at reasonable times. Directors are not personally liable for the Conservancy’s debts solely by virtue of their position."]},{"label":"Authority & Decision-Making","body":["Each Director has one vote. Governing authority rests with the Board collectively rather than with individual Directors.","Most Board decisions require a majority vote of the Directors present at a meeting where a quorum has been established. A quorum consists of at least half of the Directors currently in office.","Certain decisions require approval from a majority of all Directors in office, including:",["Establishing a committee","Removing a Director without cause","Approving transactions involving a Director’s financial interest, with the interested Director excluded from voting"],"Any two Directors may call a special Board meeting. The Board may also take action outside of a formal meeting when all Directors provide written or electronic consent."]},{"label":"Primary Point of Contact For","body":[["Matters related to their assigned committees","Committee recommendations requiring Board consideration","Organizational initiatives within their designated areas of responsibility","Communication between committees and the Board"]]}], refs: "§7.2, §7.3, §7.4.2, §7.6, §7.9, §7.14, §7.15, §7.16, §10.4, §12.6" },
    { t: 'h', text: 'Staff Roles & Reporting Structure' },
    { t: 'role', name: 'General Manager + Marketing (Haley)', fields: ['Reports to', 'Oversees'] },
    { t: 'role', name: 'House Manager + Venue Coordinator (Jen)', fields: ['Reports to', 'Oversees'] },
    { t: 'role', name: 'Property Manager (Cliff)', fields: ['Reports to', 'Oversees'] },
    { t: 'role', name: 'Venue Coordinator (Sierra)', fields: ['Reports to', 'Oversees'] },
    { t: 'role', name: 'Site Managers (Gerrie, Doreen, & Honey)', fields: ['Reports to', 'Oversees'] },
  ] },
  { id: 'areas', group: 'guide', title: 'Operational Areas', blocks: [
    { t: 'h', text: 'Restoration & New Construction' },
    { t: 'p', text: 'Focused on preservation, repair, and ongoing construction of North Star House.' },
    { t: 'role', name: 'Board Liaison', fields: ['Reports to', 'Responsibilities', 'Oversees'] },
    { t: 'role', name: 'Architect', fields: ['Reports to', 'Responsibilities', 'Oversees'] },
    { t: 'role', name: 'Co-Architect', fields: ['Reports to', 'Responsibilities', 'Oversees'] },
    { t: 'role', name: 'Contractor', fields: ['Reports to', 'Responsibilities', 'Oversees'] },
    { t: 'role', name: 'Volunteer', fields: ['Reports to', 'Responsibilities'] },
    { t: 'h', text: 'Garden & Grounds' },
    { t: 'p', text: 'Oversees landscaping, outdoor maintenance, and the care of the property’s natural environment to support aesthetics, sustainability, and visitor experience' },
    { t: 'p', text: '**Lead:** Paula Campbell' },
    { t: 'p', text: '**Responsibilities:** Plans and coordinates improvements and routine maintenance across the 14-acre property in accordance with the Master Plan. Organizes volunteers and work parties, develops project cost estimates, coordinates historic plantings and the Heritage Garden, works with the Property Manager on grounds maintenance and equipment, and coordinates with Restoration & Construction on projects affecting the landscape.' },
    { t: 'h', text: 'Interiors' },
    { t: 'p', text: 'Focuses on historically informed furnishings, finishes, and design elements within the home' },
    { t: 'p', text: '**Lead:** Rebekah Freeman' },
    { t: 'p', text: '**Responsibilities:** Maintains inventories of furnishings, displays, art, and other items within the House. Reviews and makes recommendations regarding the purchase, acceptance, restoration, placement, and removal of furnishings and artifacts, with particular attention to the historic character of the first floor. Coordinates with History and Docents on historical significance, assists with second-floor furnishings, and manages inventory and deaccession procedures in accordance with the Interiors Committee Policy.' },
    { t: 'h', text: 'Marketing & Public Communications' },
    { t: 'p', text: 'Manages how the North Star House is presented to the public.' },
    { t: 'p', text: '**Lead:** Haley Wright' },
    { t: 'p', text: '**Responsibilities:** Manages digital and print communications, including the website, social media, newsletters, press relations, event publicity, and promotional materials. Develops messaging and marketing strategies, coordinates with committees on campaigns and events, supports donor and membership outreach, manages event ticketing communications, and helps ensure consistent public-facing information across platforms.' },
    { t: 'h', text: 'Venue Team' },
    { t: 'p', text: 'Oversees venue operations' },
    { t: 'p', text: '**Lead:** ' }, TBD,
    { t: 'p', text: '**Responsibilities:** Handles client communication and overall client experience, manages rental inquiries and scheduling, coordinates tours, and oversees Site Manager scheduling. The Committee Policy does not define a separate “Venue Team,” but related responsibilities are assigned to the Administrative Subcommittee, including maintaining the property calendar, reviewing use agreements, establishing office procedures, supervising private event management, coordinating maintenance related to events, and maintaining event-use data.' },
  ] },
  { id: 'committees', group: 'guide', title: 'Committees', blocks: [
    { t: 'p', text: "Committees coordinate and manage the projects and activities of the Conservancy. Under the Committee Policy, the committees below are standing committees. They may or may not be active at any given time, depending on the projects underway and the number of people available to staff them. The President may appoint special or ad hoc committees with the consent of the Board." },
    { t: 'h3', text: "How committees work" },
    { t: 'ul', items: ["**Chairs:** The Board appoints the chair of each committee, except the Executive Committee (chaired by the Board President) and the Finance Committee (chaired by the Treasurer). The chair or co-chair is a Board member. If not, a Board member serves as the committee’s liaison to the Board.","**Reporting:** Each chair reports activities and progress to the Board every month, and sends the list of active committee members to the staff member who maintains it.","**Volunteer hours:** Volunteer hours are recorded by committee.","**Purchases:** A chair or project manager authorized to buy through an NSHC account submits receipts at the end of the month, certifying that the materials or services were needed for the project.","**Reimbursements:** When a vendor has no NSHC account, the person buying uses their own account and claims reimbursement from the Treasurer at the end of the month. The chair or project manager signs each receipt. The Treasurer may ask for verification, and if it isn’t satisfactory the claim goes to the Executive Committee to approve or deny.","**Volunteers:** Staff and committee chairs both recruit volunteers. Recruits found by a chair go to staff for emergency forms, the code of conduct and other checklist documents, and recruits found by staff go to the chair. Chairs or project managers orient new volunteers. The Board and staff share responsibility for volunteer appreciation, and staff keep the volunteer list by committee.","**Disputes:** Questions or disagreements go to the committee chair first. Appeals can be made to the Board."] },
    { t: 'h', text: "Executive Committee (First Thursday – 1pm)" },
    { t: 'p', text: "Provides executive oversight and may make decisions on behalf of the Board when necessary and permitted under the NSHC Bylaws." },
    { t: 'p', text: "**Lead:** Kenneth Underwood - Board President" },
    { t: 'p', text: "**Responsibilities:** Comprised of the President, Vice President, Secretary, Treasurer, and Immediate Past President. Meets monthly and may act on behalf of the Board when required and consistent with the Bylaws. The Executive Committee may also appoint ad hoc committees as needed." },
    { t: 'p', text: "**Administrative Subcommittee:** Oversees the business operations of the house. Maintains the yearly calendar of all uses, activities and events, reviews terms and conditions of use agreements, sets and reviews rental fees each year for Board approval, establishes office procedures and hours, supervises contracted work for private events and basic building maintenance, oversees the purchase of maintenance supplies, coordinates with Marketing on advertising for the property, and keeps data on all events held at North Star House." },
    { t: 'p', text: "**Contracts / Governance Subcommittee:** Keeps a database and schedule of pending, approved and executed contracts and agreements, prepares and reviews draft contracts, and presents final versions to the President for signature. Oversees contractual procedures such as the private rental protocol and fee structure, reviews policy documents such as the business plan, yearly priority list, capital improvement plan, bylaws and articles of incorporation, and advises on record retention and archiving." },
    { t: 'p', text: "**Finance Subcommittee:** Chaired by the Treasurer. Provides guidance on nonprofit financial management, assures compliance with federal and state nonprofit accounting rules, develops the proposed budget for the next fiscal year, reviews grant proposals for manageability and fit with NSHC goals, and assures that financial reporting meets the needs of directors, committees and supporters and that records support internal and external audits." },
    { t: 'h', text: "Planning Committee (First Tuesday – 12:30pm)" },
    { t: 'p', text: "Focuses on long-term development, organizational coordination, and strategic priorities." },
    { t: 'p', text: "**Lead:** Rick Panos" },
    { t: 'p', text: "**Responsibilities:** Reviews and monitors the Master Plan; oversees plans for landscaping, historic gardens, lighting, infrastructure, and signage; develops proposed improvement projects; and submits projects, priorities, and funding recommendations to the Board. Maintains design standards, coordinates permitting and zoning compliance, and maintains relationships with government agencies. The committee may approve plans and major plan modifications by majority vote, with appeals going to the Board." },
    { t: 'p', text: "**Voting members:** The chairs of the Planning, Interiors, Restoration and Construction, and Grounds committees, plus the project managers appointed by Restoration and Construction. Motions need a first and second and pass by majority vote." },
    { t: 'p', text: "**Chair duties:** Sets a time and place for regular meetings, records the voting members, prepares and distributes an agenda with supporting documents, conducts the meeting and calls votes, prepares recommendations for any Board votes, and sends a monthly report to the Board before its meeting. Anyone who wants an item on the agenda should contact the chair." },
    { t: 'h', text: "Restoration and Construction Committee" },
    { t: 'p', text: "Carries out the restoration and construction work the Board has approved, with volunteers led by project managers." },
    { t: 'p', text: "**Lead:** " },
    TBD,
    { t: 'p', text: "**Responsibilities:** Solicits, screens and orients volunteers for construction work the Board has prioritized, develops cost estimates for each approved project, obtains contractor proposals when a contract is needed, and coordinates delivery of materials and equipment. Works with the Planning Committee to maintain as-built drawings and meet design standards and permit requirements, and coordinates with the Grounds Committee on any work that changes the grounds. Submits a yearly work plan to the Board with planned improvements, anticipated costs and priorities, and the chair sends a monthly report to the Board." },
    { t: 'p', text: "**Project managers:** Appointed for Restoration (first floor, front stairway and second floor foyer) and Construction (second floor). They attend Planning Committee meetings as voting members, onboard, supervise and train volunteers, and manage their project budget and supplies. They may move money between line items, but the total project budget can’t be exceeded without Board approval. They consult the chair on major changes and refer unresolved disagreements to the chair, who makes final volunteer assignments." },
    { t: 'h', text: "Grounds Committee" },
    { t: 'p', text: "Responsible for improving and maintaining the 14-acre landscape of North Star House." },
    { t: 'p', text: "**Lead:** Paula Campbell" },
    { t: 'p', text: "**Responsibilities:** Takes the lead in planning landscape improvements in line with the Master Plan and brings plans and projects to the Planning Committee and the Board for approval. The chair serves on the Planning Committee. Solicits and screens volunteers for grounds work, develops cost estimates for new projects, and works with the Property Manager to schedule routine maintenance such as mowing and irrigation and to maintain grounds equipment, the shop building and material stockpiles. Organizes work parties for landscaping, signage and paths, assigns subcommittees to maintain historic plantings, and coordinates crews and projects with the Restoration and Construction Committee. Project managers are appointed as needed for new projects, and the chair sends a monthly report to the Board." },
    { t: 'h', text: "Interiors Committee" },
    { t: 'p', text: "Looks after the furnishings, displays and other items that are permanently kept in the house." },
    { t: 'p', text: "**Lead:** Rebekah Freeman" },
    { t: 'p', text: "**Responsibilities:** Keeps an inventory of the permanent furnishings and artifacts, and recommends to the Board what to purchase, accept, maintain or remove on the first and second floors. On the first floor, it acquires, maintains and registers artifacts and furnishings that were, may have been, or would have been in the house from 1900 to 1920, keeping as close as possible to the Craftsman style. Gifts valued under $300 can be accepted by committee majority vote, and anything at $300 or more needs Board approval on the committee’s recommendation. The chair serves on the Planning Committee. Consults the History Committee about first-floor items and the Venue Team and Docent chair about placement, assists with second-floor furniture, and helps the Gallery Procurement Subcommittee obtain art for the Swan-Levine Gallery." },
    { t: 'p', text: "**Standards & procedures:** Items are removed from the collection following the Gift Acceptance Protocol and the donor’s wishes on the Gift Inquiry Form. Sale proceeds go to the Treasurer and are credited only to the Interiors budget. Each item gets an identification label and a database entry covering its origin, estimated value and any sale, and the inventory is reviewed every year. Restoration is done professionally. The committee decides the furniture layout for each lower-floor room and provides photos so renters can return furniture to its place, and decides which furnishings are used or stored for each event." },
    { t: 'p', text: "**Meetings:** Held at the committee’s discretion, with minutes sent monthly to the Planning Committee and the Board. A quorum is needed to meet, decisions are by majority vote, and absent members may vote by email within three days." },
    { t: 'h', text: "Development Committee (First Thursday – 10am)" },
    { t: 'p', text: "Leads fundraising and donor engagement initiatives, including sponsorships, grants, memberships, and legacy giving programs." },
    { t: 'p', text: "**Lead:** Kaelen Jennings" },
    { t: 'p', text: "**Responsibilities:** Manages the Conservancy’s comprehensive fundraising and outreach program to support maintenance and restoration of North Star House. Oversees or coordinates Membership, Sponsorship, Grants, Major Events, Major Corporate Sponsorship, Project Fundraising, Legacy Giving, and related fundraising activities. Under the Committee Policy this is a staff-led committee of volunteers and staff, and the chair sends a monthly report to the Board." },
    { t: 'p', text: "**Membership:** Recruits members and engages the community, keeps the databases of members, volunteers, committees and donors, writes renewal and thank-you letters, and works with the President on the annual appeal letter." },
    { t: 'p', text: "**Sponsorship:** Runs a year-round program that recruits and maintains up to 40 annual sponsors, sets each sponsor’s annual commitment (money or in-kind), promotes sponsors at events, online and on the annual sign board, keeps a file on each sponsor, and thanks every sponsor each year through a personal contact." },
    { t: 'p', text: "**Grants:** Researches funding opportunities that fit ongoing needs, reviews feasibility with the Development Committee, coordinates the application team, writes and submits applications, keeps GuideStar and state registry listings current, sets up grant-compliant bookkeeping with the Treasurer, and submits progress and financial reports to funders." },
    { t: 'p', text: "**Legacy Giving:** Prepares the legal structure for estate giving and reaches out to financial advisors, estate planners and the legal community." },
    { t: 'h', text: "Events Committee (Second Tuesday – 10am)" },
    { t: 'p', text: "Plans public and donor events, manages refreshments, and coordinates volunteer support." },
    { t: 'p', text: "**Lead:** " },
    TBD,
    { t: 'p', text: "**Responsibilities:** Plans, manages, and produces annual NSHC-sponsored events, including fundraisers and educational and membership events. Develops the yearly event calendar for Board approval, coordinates volunteer, donor, and member appreciation events, and works with Marketing on publicity, ticketing, and promotional materials. Solicits financial and in-kind event support, highlights sponsors, supporters and members, and coordinates with other committees on proposed public and in-house events. Creates a checklist other committees can use when they produce events. The Board produces the volunteer appreciation event with staff support and that checklist. The chair resolves disputes, with appeals to the Board, and sends monthly reports to the Board." },
    { t: 'h', text: "History Committee (Meeting Time Undetermined)" },
    { t: 'p', text: "Leads historical research, documentation, interpretation, and preservation of information relating to North Star House, its grounds, people, and regional context." },
    { t: 'p', text: "**Lead:** " },
    TBD,
    { t: 'p', text: "**Responsibilities:** Researches, preserves, and presents the history of North Star House and its grounds. Maintains historical records, photographs, archival materials, and inventories of historically significant information. Provides historical materials to the Docent Committee, works with Marketing and Docents to review historical information shared publicly, advises other committees on historical accuracy, and develops interpretive displays, lectures, articles, videos, and other educational materials." },
    { t: 'p', text: "**Subcommittees:** Archiving organizes and maintains permanent records and photographs. Historical researches the history of the house and its inhabitants, supplies material to Docents and marketing, and maintains the history library. Docent trains and supports docents and develops public, private and topic tours. Written Interpretive Display conveys the history through written displays and photographs, working with the Historical Subcommittee on content." },
    { t: 'h', text: "Docent Committee (Second & Fourth Thursday – 1pm)" },
    { t: 'p', text: "Oversees the tour program, ensuring engaging and accurate interpretation." },
    { t: 'p', text: "**Lead:** Rich Hill" },
    { t: 'p', text: "**Responsibilities:** Trains and supports volunteers serving as docents, develops public and private tours in coordination with the History Committee, and maintains the overall tour program. Works with historical researchers to ensure information presented to visitors is accurate and appropriate. Under the current Committee Policy, the docent function is structured as a subcommittee of the History Committee rather than as a separate standing committee." },
    { t: 'p', text: "**Committee reporting:** each chair is responsible for reporting committee activities and project progress to the Board monthly. The chair also maintains/provides committee membership information, while the Board Secretary maintains the official roster of active committees." },
  ] },
  { id: 'together', group: 'guide', title: 'How We Work Together', blocks: [
    { t: 'p', text: 'Clear communication and shared access are essential to how we operate at the North Star House. As a working board with limited staff and high volunteer involvement, we depend on organization, transparency, and teamwork to keep everything moving.' },
    { t: 'h', text: 'Who to Contact for What' },
    { t: 'table', head: ['Topic / Area', 'Contact', 'Method'], rows: [
      ['Any issues related to house supplies, cleaning needs, or general on-site upkeep.', 'Jen McGuire', 'jen@thenorthstarhouse.org · 530-575-2451'],
      ['General operations, systems, volunteers and inter-department coordination', 'Haley Wright', 'media@thenorthstarhouse.org · 530-913-6348'],
      ['First Floor Restoration', 'Rick Panos', 'papapanos1969@gmail.com · 562-208-8654'],
      ['Second Floor Construction', 'Andy Wright', 'Andy@thenorthstarhouse.org · 530-913-0377'],
      ['Garden & Grounds', 'Paula Campbell', 'paulacampbell@pacbell.net · 530-263-4113'],
      ['Submissions for board review or decisions', 'Ken Underwood', 'underwood.kenneth@gmail.com · 530-537-5051'],
      ['Budget or Finance', 'Wyn Spiller', 'wyn.spiller@gmail.com · 530-913-6470'],
      ['AV & Electrical', 'Tom Milam', 'tech@thenorthstarhouse.org · 530-263-3352'],
      ['Social media, website updates, newsletter submissions, and promotional materials', 'Haley Wright', 'media@thenorthstarhouse.org · 530-913-6348'],
      ['Rental tours, contracts, setup logistics, and venue use', 'Jen McGuire', 'jen@thenorthstarhouse.org · 530-575-2451'],
      ['Other questions', 'Ask Office', ''],
    ] },
  ] },
  { id: 'governance', group: 'guide', title: 'Governance & Decision Making', blocks: [
    { t: 'p', text: '**Voting Process:** Each board member has one vote. Decisions are approved by majority vote.' },
    { t: 'p', text: '**Decision Log:** All board decisions are recorded in the official meeting minutes, prepared by the Board Secretary. These minutes serve as the permanent decision log.' },
    { t: 'p', text: '**Submissions:** Any proposals, requests, or materials requiring board review must be submitted through the Board Secretary to ensure proper documentation and circulation.' },
    { t: 'p', text: '**Transparency:** Summaries of key decisions may be shared with staff, volunteers, or committees to maintain alignment and communication.' },
    { t: 'p', text: '**Conflict of Interest Policy:** The North Star House is committed to the highest standards of integrity, accountability, and transparency. Board members, staff, and volunteers must avoid situations where personal, financial, or professional interests conflict—or appear to conflict—with the best interests of the organization.' },
    { t: 'h', text: 'Key Guidelines' },
    { t: 'ul', items: ['Board members must disclose any actual or potential conflict of interest in writing or during a meeting.', 'Individuals with a conflict must abstain from discussion and voting on the matter.', 'Disclosures will be recorded in the meeting minutes by the Secretary.', 'Annual conflict of interest forms must be completed by all board members.'] },
  ] },
  { id: 'bylaws', group: 'guide', title: "Bylaws at a Glance", blocks: [
    {"t":"p","text":"The bylaws of the North Star Historic Conservancy were adopted on April 16, 2020. They establish how the organization is governed, how decisions are made, and the responsibilities of its Board of Directors and Officers."},
    {"t":"p","text":"The following summary is intended to make the bylaws more accessible and easier to reference. The official bylaws remain the governing authority if any information in this guide differs from the original document."},
    {"t":"h2","text":"Organizational Structure"},
    {"t":"ul","items":["**Legal Name:** The North Star Historic Conservancy.","**Organization Type:** A California nonprofit public benefit corporation established for charitable and educational purposes.","**Principal Office:** 12075 Auburn Road, Grass Valley, California 95945.","**Political Activity:** The Conservancy is nonpartisan and does not participate in political campaigns. Lobbying may not constitute a substantial portion of its activities.","**Organizational Assets:** All property, funds, and other assets must support the organization’s charitable and educational purposes. Individuals may receive reasonable compensation for services, but may not privately benefit from the organization’s assets.","**Dissolution:** If the organization dissolves, its remaining assets must be transferred to another qualifying 501(c)(3) charitable organization.","**Membership:** The Conservancy does not have voting members. The Board may establish non-voting associate membership opportunities."]},
    {"t":"ref","text":"Bylaw references: Articles 1–6"},
    {"t":"h2","text":"Board of Directors"},
    {"t":"h3","text":"Board Composition & Terms"},
    {"t":"ul","items":["**Board Size:** The Board consists of a minimum of three and a maximum of fifteen Directors.","**Length of Service:** Directors are elected at the annual Board meeting and serve three-year terms.","**Compensation:** Directors serve on a voluntary basis and do not receive compensation for their Board service. Approved organizational expenses may be reimbursed."]},
    {"t":"h3","text":"Board Vacancies & Resignations"},
    {"t":"p","text":"A Board position may become vacant when a Director resigns, passes away, is removed, or when the Board increases the number of available seats."},
    {"t":"p","text":"The Board may appoint an individual to fill a vacant position."},
    {"t":"p","text":"Directors wishing to resign must submit written notice to the Chairperson, President, Secretary, or Board of Directors."},
    {"t":"h3","text":"Removal of a Director"},
    {"t":"p","text":"The Board may declare a Director’s position vacant under certain circumstances, including:"},
    {"t":"ul","items":["Missing five Board meetings within a calendar year.","Being convicted of a felony.","Being legally declared incapable of managing their affairs under the applicable bylaw provision.","Being found by a court to have violated duties established under California nonprofit law."]},
    {"t":"p","text":"The Board may also remove a Director without cause through a majority vote of all Directors currently in office."},
    {"t":"ref","text":"Bylaw references: §7.1–7.4, §7.9.3, §7.15"},
    {"t":"h2","text":"Board Meetings"},
    {"t":"h3","text":"Annual Meeting"},
    {"t":"p","text":"The Board must hold at least one annual meeting to conduct essential organizational business, including:"},
    {"t":"ul","items":["Electing Directors.","Electing Officers.","Reviewing and approving the organizational budget."]},
    {"t":"h3","text":"Regular Meetings"},
    {"t":"p","text":"Regular Board meetings are held according to the schedule established by the Board. Separate meeting notices are not required when the schedule has already been formally adopted."},
    {"t":"h3","text":"Special Meetings"},
    {"t":"p","text":"A special Board meeting may be called by:"},
    {"t":"ul","items":["The Chairperson","The President","The Vice President","The Secretary","Any two Directors"]},
    {"t":"h3","text":"Meeting Notice Requirements"},
    {"t":"p","text":"When notice is required, Directors must be notified within the following timeframes:"},
    {"t":"table","head":["Notification Method","Minimum Notice"],"rows":[["First-class mail","4 days"],["Personal delivery","48 hours"],["Telephone","48 hours"],["Email or fax, with prior consent","48 hours"]]},
    {"t":"h3","text":"Remote Participation"},
    {"t":"p","text":"Directors may participate in meetings by telephone or similar communication technology, provided all participants can hear one another."},
    {"t":"ref","text":"Bylaw references: §7.5–7.8"},
    {"t":"h2","text":"Voting & Decision-Making"},
    {"t":"h3","text":"What Is a Quorum?"},
    {"t":"p","text":"A quorum is the minimum number of Directors who must be present for the Board to officially conduct business."},
    {"t":"p","text":"At least half of the Directors currently in office must be present."},
    {"t":"p","text":"For example, if the Board has ten Directors, at least five must be present to establish a quorum."},
    {"t":"h3","text":"Standard Board Decisions"},
    {"t":"p","text":"Most decisions require approval from a majority of the Directors present at a meeting where a quorum has been established."},
    {"t":"p","text":"Each Director has one vote."},
    {"t":"h3","text":"Decisions Requiring Additional Approval"},
    {"t":"p","text":"Certain decisions require approval from a majority of all Directors currently in office, rather than simply a majority of those attending the meeting."},
    {"t":"p","text":"These include:"},
    {"t":"ul","items":["Establishing a Board Committee.","Removing a Director without cause.","Approving a transaction in which a Director has a material financial interest, subject to conflict-of-interest requirements."]},
    {"t":"h3","text":"Decisions Outside of Board Meetings"},
    {"t":"p","text":"The Board may take official action without holding a meeting if every Director provides written consent, including consent submitted by email."},
    {"t":"ref","text":"Bylaw references: §7.9, §7.14"},
    {"t":"h2","text":"Board Officers"},
    {"t":"h3","text":"Officer Positions"},
    {"t":"p","text":"The organization’s designated Officer positions are:"},
    {"t":"ul","items":["President","Vice President","Immediate Past President","Secretary","Treasurer"]},
    {"t":"p","text":"The Board may establish additional Officer positions as needed."},
    {"t":"h3","text":"Elections & Terms"},
    {"t":"p","text":"Officers are elected at the annual Board meeting and serve one-year terms. Officers may serve up to three consecutive terms, subject to the provisions of the bylaws."},
    {"t":"p","text":"The President may not simultaneously hold the position of Secretary or Treasurer."},
    {"t":"h3","text":"Officer Vacancies & Removal"},
    {"t":"p","text":"The Board may remove an Officer with or without cause."},
    {"t":"p","text":"When an Officer position other than President becomes vacant, the President may appoint a temporary replacement for up to 60 days or until the next regular Board meeting."},
    {"t":"h3","text":"Executive Director"},
    {"t":"p","text":"The Board may appoint an Executive Director to oversee the organization’s day-to-day operations. If an Executive Director has not been appointed, the President assumes those responsibilities."},
    {"t":"ref","text":"Bylaw references: Article 9"},
    {"t":"h2","text":"Committees"},
    {"t":"p","text":"Committees support the work of the Board by focusing on specific areas of the organization’s operations, programs, and strategic priorities."},
    {"t":"h3","text":"Board Committees"},
    {"t":"p","text":"Board Committees are established through a majority vote of all Directors currently in office."},
    {"t":"p","text":"Each Board Committee must include at least two Directors. Individuals who are not Board members may also participate, but the Chair of a standing committee must be a Director."},
    {"t":"p","text":"Committees operate within the authority granted to them by the Board. They may not independently:"},
    {"t":"ul","items":["Amend the bylaws.","Fill vacancies on the Board.","Establish Director compensation.","Appoint other Board Committees.","Approve transactions involving a Director’s financial interest, except as specifically permitted by the bylaws."]},
    {"t":"h3","text":"Advisory Committees"},
    {"t":"p","text":"Advisory Committees are temporary groups established to address a specific project, objective, or organizational need."},
    {"t":"p","text":"Their recommendations must be approved by the Board. Once their assigned work is complete, the committee is dissolved."},
    {"t":"h3","text":"Audit Committee"},
    {"t":"p","text":"An Audit Committee is required in any year the organization’s gross revenue reaches $2 million or more, as defined by the applicable requirements."},
    {"t":"ref","text":"Bylaw references: Article 8"},
    {"t":"h2","text":"Financial Management"},
    {"t":"h3","text":"Financial Oversight"},
    {"t":"p","text":"The Board is responsible for ensuring that the organization’s financial resources are managed responsibly and used to support its charitable purpose."},
    {"t":"h3","text":"Financial Authorizations"},
    {"t":"table","head":["Financial Activity","Authorization"],"rows":[["Checks and financial instruments","Signed by the Treasurer and countersigned by the President, unless otherwise authorized by the Board."],["Contracts and agreements","Signed only by an Officer or representative formally authorized by the Board."],["Donations and gifts","Accepted by the Board in support of the organization’s charitable purposes."],["Bank deposits","Deposited into organizational accounts at financial institutions approved by the Board."]]},
    {"t":"h3","text":"Conflicts of Interest"},
    {"t":"p","text":"Directors and Officers must act in the best interests of the organization rather than for personal financial benefit."},
    {"t":"p","text":"A transaction involving a Director’s or Officer’s material financial interest may only be approved when the required conditions are met, including:"},
    {"t":"ul","items":["The transaction benefits the Conservancy.","The terms are fair and reasonable.","The Board determines that a more advantageous arrangement was not available.","The Board approves the transaction in good faith without counting the interested Director’s vote.","The Board’s findings and decision are documented in the meeting minutes."]},
    {"t":"h3","text":"Loans to Directors & Officers"},
    {"t":"p","text":"The organization generally may not provide loans to Directors or Officers without approval from the California Attorney General, except in the limited circumstances outlined in the bylaws."},
    {"t":"h3","text":"Liability & Legal Protection"},
    {"t":"p","text":"Directors are not personally responsible for the organization’s debts solely because of their Board service."},
    {"t":"p","text":"The bylaws also establish provisions for indemnification, which may provide legal and financial protection to Directors, Officers, employees, and authorized representatives under qualifying circumstances."},
    {"t":"ref","text":"Bylaw references: §7.16, Articles 10, 11 and 13"},
    {"t":"h2","text":"Organizational Records & Reporting"},
    {"t":"h3","text":"Required Records"},
    {"t":"p","text":"The Conservancy maintains official organizational records, including:"},
    {"t":"ul","items":["Board and committee meeting minutes.","Official Board and committee decisions.","Meeting notices, waivers, written consents, and recorded objections.","Financial records and accounting documents.","Articles of Incorporation.","Current bylaws.","Federal tax-exemption application.","Annual tax returns for the previous three years."]},
    {"t":"p","text":"These records are maintained at the organization’s principal office."},
    {"t":"h3","text":"Annual Reporting"},
    {"t":"p","text":"An annual report must be provided to every Director within 120 days following the end of the fiscal year."},
    {"t":"p","text":"The report includes:"},
    {"t":"ul","items":["Organizational assets and liabilities.","Revenue and expenses.","Certain significant financial transactions.","Certain transactions involving financially interested individuals.","Organizational activities and accomplishments throughout the year."]},
    {"t":"h3","text":"Access to Records"},
    {"t":"p","text":"Every Director has the right to inspect the organization’s books, records, and property at any reasonable time."},
    {"t":"ref","text":"Bylaw references: Article 12"},
    {"t":"h2","text":"Amendments to the Bylaws"},
    {"t":"p","text":"The Board may adopt, amend, or repeal the bylaws at a properly called Board meeting."},
    {"t":"p","text":"Before the meeting, Directors must receive written notice explaining the proposed changes and the reasons for them."},
    {"t":"p","text":"If an existing bylaw provision requires a specific voting threshold, any amendment to that provision must meet the same voting requirement."},
    {"t":"p","text":"An amendment may not extend a Director’s existing term of office."},
    {"t":"ref","text":"Bylaw references: §15.1"},
    {"t":"rule"},
    {"t":"p","text":"**Official Governing Document:** This section serves as a general reference for understanding the Conservancy’s governance structure and operating requirements. Board members should consult the official bylaws when making governance, financial, procedural, or policy decisions."},
  ] },
  { id: 'guidelines', group: 'guide', title: 'Volunteer & Staff Guidelines', blocks: [
    { t: 'p', text: 'The North Star House depends on the dedication of its volunteers and staff to fulfill its mission. These guidelines outline the expectations, procedures, and supports in place to ensure that everyone has a safe, rewarding, and productive experience.' },
    { t: 'h', text: 'Onboarding & Training' },
    { t: 'ul', items: ['**Staff and volunteers** complete an orientation that includes an overview of the history, mission, and values of the North Star House.', '**Training** is provided specific to roles (docenting, restoration, events, admin, etc.) and may include shadowing, written instructions, or committee-led.', '**Mentorship** is encouraged; new volunteers are paired with experienced team members when possible.'] },
    { t: 'h', text: 'Time Tracking' },
    { t: 'ul', items: ['All volunteers must sign in and out on the official tracking kiosk.', { text: 'Hours are recorded for:', sub: ['Grant reporting', 'Donor recognition', 'Organizational planning', 'Time tracking helps us recognize and ensure our records reflect the true impact of the community.'] }] },
    { t: 'h', text: 'Safety & Liability' },
    { t: 'ul', items: ['All volunteers and staff must sign a **waiver of liability** before participating in activities.', '**Emergency contact information** is collected during onboarding and kept on file.', 'Safety training (e.g., fire suppression, tool usage, first aid awareness) is offered as needed.', 'Any incident or injury must be reported immediately to staff or a board liaison.'] },
    { t: 'h', text: 'Conduct Expectations' },
    { t: 'ul', items: ['Treat all visitors, volunteers, staff, and board members with respect and professionalism.', 'Maintain honesty and transparency in all interactions.', 'Follow established procedures for opening/closing, events, and property use.', 'Uphold the mission of the North Star House by representing it positively in the community.', 'Avoid conflicts of interest or situations that could reflect poorly on the organization.'] },
    { t: 'h', text: 'Expenses & Reimbursements' },
    { t: 'ul', items: ['Receipts must be submitted within 60 days to request reimbursement.', 'Reimbursement requests are reviewed by the Treasurer and processed according to organizational policy.'] },
    { t: 'h', text: 'Opening & Closing Procedures' },
    { t: 'ul', items: ['**Opening:** Unlock main entry, turn on necessary lights & systems.', '**Closing:** Secure all doors, confirm lights & systems are off, and lock up any equipment.'] },
    { t: 'h', text: 'Recognition & Appreciation' },
    { t: 'ul', items: ['NSH tracks volunteer hours to celebrate contributions and community impact.', 'Volunteers will be invited to appreciation events and recognized publicly when appropriate.'] },
    { t: 'note', text: 'These guidelines support a respectful, historic, and community-centered environment. Together, we honor the legacy of the North Star House while building a welcoming space for all.' },
  ] },
  { id: 'pillars', group: 'guide', title: 'Core Program Pillars', blocks: [
    { t: 'p', text: 'The North Star House operates through five interconnected program areas that reflect its mission and maximize its impact.' },
    { t: 'p', text: '**History & Preservation:** Through docent-led tours, volunteer opportunities, and ongoing restoration efforts, we are committed to protecting and sharing the legacy of the North Star House. This pillar ensures the historical integrity of the site remains central to all we do.' },
    { t: 'p', text: '**Weddings & Private Events:** As our largest source of earned revenue, weddings and private rentals provide essential funding for preservation and operations. These events support our sustainability while introducing new audiences to the beauty and history of the House.' },
    { t: 'p', text: '**Community:** From public gatherings and seasonal events to lectures, shows, and civic partnerships, our community programming connects people to the House in meaningful ways. These events foster a sense of belonging and broaden our reach across generations.' },
    { t: 'p', text: '**Arts:** Workshops, classes, and collaborations with local artists and creatives make the North Star House a vibrant cultural space. This programming elevates regional talent while inviting guests to engage with the arts in a historic setting.' },
    { t: 'p', text: '**Education:** Our mentorship and internship programs offer young people hands-on opportunities to build real-world skills. Volunteers gain valuable experience and professional references, supporting both personal growth and long-term community investment in the site.' },
  ] },
  { id: 'messaging', group: 'guide', title: 'Key Messaging', blocks: [
    { t: 'note', text: 'Designed by Julia Morgan; Restored by You' },
    { t: 'p', text: 'The North Star House is more than a historic building: it is a gathering place with purpose. Designed by Julia Morgan, this estate has long stood as a symbol of creativity, community, and resilience. Today, every event, tour, and program held here supports the continued preservation of the House and helps write the next chapter of its story.' },
    { t: 'p', text: 'Our mission is rooted in honoring the past while serving the present, bringing the House to life through weddings, public events, workshops, and educational programs that generate essential revenue while strengthening our community.' },
    { t: 'p', text: 'We believe that historic spaces should be living, accessible, and relevant. That’s why we focus on creative programming, community partnerships, and real-world learning opportunities that invite people to engage, connect, and grow. Volunteers and donors are not just supporting a cause: **they are shaping a legacy.**' },
    { t: 'p', text: 'At its core, the North Star House stands as proof that preservation and progress can go hand in hand. Every restored room, every celebration, and every visitor represents a step forward.' },
    { t: 'p', text: '**Shorter Version:** The North Star House is a restored Julia Morgan–designed estate where history lives and community comes together. Through weddings, events, classes, and volunteer efforts, we keep this historic space vibrant and purposeful. Every gathering supports its preservation and ensures it remains a gathering place for generations to come.' },
  ] },
  { id: 'pillar-messaging', group: 'guide', title: 'Pillar Support – Key Messaging', blocks: [
    { t: 'h', text: 'History & Preservation' },
    { t: 'p', text: 'The North Star House is a nationally recognized historic site, and preserving it is at the heart of our mission. Through guided tours, restoration efforts, and volunteer opportunities, we honor the legacies of Julia Morgan and Mary Hallock Foote while keeping the past alive for future generations. Supporting this pillar ensures the House remains a vibrant, living testament to California’s cultural heritage.' },
    { t: 'h', text: 'Weddings & Private Events' },
    { t: 'p', text: 'Weddings and private events are our primary source of earned income and play a crucial role in restoring the North Star House. Each celebration directly supports our preservation efforts and public programs, allowing us to welcome more people through our doors. Choosing our venue means celebrating in a timeless setting while contributing to something bigger.' },
    { t: 'h', text: 'Community' },
    { t: 'p', text: 'The North Star House was built to bring people together, and today it continues that legacy through seasonal events, public gatherings, lectures, and civic partnerships. These programs foster connection across generations and create meaningful experiences for all. Community support helps us remain a welcoming, inclusive space where history and togetherness thrive.' },
    { t: 'h', text: 'Art' },
    { t: 'p', text: 'Once the home of writer and illustrator Mary Hallock Foote, the North Star House has always been a place where creativity belongs. Today, we carry that legacy forward by offering workshops, classes, and collaborations with local artists that celebrate both history and self-expression. Supporting the arts here means nurturing regional talent and honoring a tradition of storytelling, creativity, and cultural enrichment in a setting built to inspire.' },
    { t: 'h', text: 'Education' },
    { t: 'p', text: 'Our internship and mentorship programs empower youth and emerging professionals to gain real-world skills in trades, events, marketing, preservation, and more. These hands-on experiences foster confidence, curiosity, and a deep connection to community service. Supporting education at North Star House means shaping futures while sustaining our mission through the next generation.' },
  ] },
  { id: 'faq', group: 'guide', title: 'Frequently Asked Questions', blocks: [
    { t: 'faq', q: 'What is the mission of the North Star Historic Conservancy?', a: '**Mission Statement:** To restore North Star House as a cultural gathering center, bringing the magic of the arts, theater, literature, history and music to generations of children, youth, and adults as well as providing a unique environment that nourishes the creative spirit.' },
    { t: 'faq', q: 'What parts of the House are currently restored?', a: 'The first floor is largely restored and used for tours, classes, weddings, and events. The second floor remains mostly unfinished and is a current focus for restoration fundraising and strategic development. Infrastructure improvements, fire safety upgrades, and ADA accessibility projects are also underway.' },
    { t: 'faq', q: 'Is the North Star House rentable for weddings or events?', a: 'The North Star House is rentable for weddings, celebrations, and other private events. For availability, tours, and pricing, visit our website or email us directly.' },
    { t: 'faq', q: 'How is the site used during the week?', a: 'On weekdays, the House supports volunteer projects, restoration work, public tours, and creative-led rentals. This allows us to give back to the community while growing awareness and appreciation for the property’s historic and cultural value.' },
    { t: 'faq', q: 'Do you offer tours of the House?', a: 'Public tours are offered on the second and fourth Thursday of each month from 1-3pm. Private tours can also be scheduled upon request.' },
    { t: 'h', text: 'How is the House funded?' },
    { t: 'p', text: 'Funding comes from:' },
    { t: 'ul', items: ['Venue rentals', 'Individual donations', 'Membership programs', 'Grants', 'Sponsorships', 'Fundraising events', 'In-kind contributions and volunteer time'] },
    { t: 'p', text: 'Every dollar supports our preservation efforts and community programming.' },
    { t: 'h', text: 'How can I get involved?' },
    { t: 'p', text: 'There are many ways to help:' },
    { t: 'ul', items: ['Volunteer with one of our teams (docents, restoration, events, landscaping, etc)', 'Become a member and support our mission year-round', 'Attend or host an event', 'Donate or sponsor a program', 'Purchase a commemorative brick'] },
    { t: 'p', text: 'Visit our website or speak to a staff member for more details.' },
    { t: 'h', text: 'What kind of programs do you offer?' },
    { t: 'p', text: 'We host a mix of:' },
    { t: 'ul', items: ['Public tours', 'Community events', 'Arts and cultural workshops', 'Historical lectures', 'Seasonal activities'] },
    { t: 'p', text: 'We also welcome collaboration ideas from creatives, educators, and nonprofits.' },
  ] },
  { id: 'gift', group: 'guide', title: 'Gift Acceptance Protocol & Internal Intake Checklist', blocks: [
    { t: 'note', text: 'North Star House – Interiors Committee | August 2025' },
    { t: 'p', text: '**Purpose:** To ensure all offered items are received, reviewed, and responded to with transparency, gratitude, and historical appropriateness.' },
    { t: 'h', text: '1. Initial Offer of Donation' },
    { t: 'ul', items: ['Any team member receiving a donation offer (verbal or written) refers the donor to the Interiors Lead or designated intake contact.', { text: 'Interiors Lead shall provide donor with a standardized Gift Inquiry Form to outline:', sub: ['Item description and photos', 'Known provenance or historical background', 'Any donor preferences (display, acknowledgement, return if unused)', 'Timeline for response or transfer'] }] },
    { t: 'h', text: '2. Acknowledgment & Response Timeline' },
    { t: 'ul', items: ['Interiors Lead sends acknowledgment via email within 3 business days of receiving completed form.', 'Committee meets (or conducts email review) to assess within 2 weeks, barring urgent items.', 'A formal decision (acceptance or decline) must be communicated to the donor within 30 days.'] },
    { t: 'h', text: '3. Review & Approval Process' },
    { t: 'ul', items: [{ text: '**Interior Committee evaluates based on:**', sub: ['Historical relevance or stylistic compatibility', 'Condition and feasibility of restoration, if needed', 'Storage or display capacity; Where or how will it be used?', 'Long-term significance or alignment with current priorities'] }, { text: '**If approved:**', sub: ['Formal acceptance letter sent to donor, including any terms (e.g., placement, acknowledgment)', 'If high level donor, letter should come from BOD or President', 'Documentation filed for committee and Board records'] }, { text: '**If declined:**', sub: ['A respectful Decline Letter will be sent with a thoughtful explanation'] }] },
    { t: 'p', text: '**All accepted or declined offers will be documented and summarized in the Interiors Committee’s monthly report to the Board.**' },
    { t: 'h', text: 'Internal Intake Checklist' },
    { t: 'p', text: '**Donated Item:**' },
    { t: 'h', text: 'Upon Receipt of Inquiry' },
    { t: 'check', items: ['Confirm donor completed all required fields', 'Verify attached photos—if not provided, request before proceeding', 'Log date of submission', 'Acknowledge receipt (within 3 business days)', 'Assign to Interiors Lead (or designated reviewer)', 'If a high-level donor, notify Board of Directors immediately'] },
    { t: 'h', text: 'Review Process' },
    { t: 'check', items: ['Schedule or initiate committee assessment', { text: 'Confirm historical relevance or stylistic compatibility', sub: ['Check authenticity and verify stated value against researched value'] }, 'Evaluate condition and restoration feasibility', { text: 'Assess storage and display capacity', sub: ['Where and how can item be used?'] }, { text: 'Cross-check donor wishes or conditions', sub: ['OK to sell or donate or return to donor?'] }] },
    { t: 'h', text: 'Follow-Up Actions' },
    { t: 'check', items: [{ text: 'Communicate formal decision within 30 days', sub: ['Acceptance letter sent', 'Decline letter sent'] }, 'Compare supplied photos to in-person inspection', 'Coordination of pickup and/or delivery if accepted', 'Catalog and photograph item for records', 'Acknowledge donor in newsletter (if permission granted)', 'File record for committee and archival use'] },
    { t: 'note', text: 'If a high level donor, acceptance or rejection letter should come from the BOD president.' },
    { t: 'h', text: 'Acceptance Letter' },
    { t: 'quote', paras: ['Dear [Donor Name],', 'On behalf of the North Star House Interiors Committee, I extend our sincere appreciation for your offer of [item(s)]. Following careful review, we are pleased to formally accept this generous donation, which reflects a meaningful contribution to the ongoing preservation and interpretation of the House.', 'We recognize the historical and aesthetic significance of your gift and are committed to stewarding it with the respect it deserves. A member of our team will be in touch to coordinate logistical details regarding receipt and documentation.', 'Your generosity will be acknowledged in our forthcoming communications with the Board and broader community, and the item(s) will be cataloged as part of our archival record.'] },
    { t: 'h', text: 'Denial Letter' },
    { t: 'quote', paras: ['Dear [Donor Name],', 'Thank you for your kind offer of [item(s)] to the North Star House. We are genuinely grateful for your thoughtfulness and the interest you have shown in supporting our preservation efforts.', 'After thorough consideration by the Interiors Committee, we regret to inform you that we are unable to accept the item(s) at this time. This decision reflects alignment with our current interpretive goals and capacity constraints, and in no way diminishes our appreciation for your generosity.', 'We remain deeply grateful for your support of the House and hope you will continue to engage with our work in the future. Should circumstances change, we welcome future correspondence.'] },
  ] },
  { id: 'coming', group: 'guide', title: 'Coming Soon', blocks: [
    { t: 'p', text: 'Still to be written:' },
    { t: 'arrows', items: [['Official Code of Conduct', 'Board'], ['Executive Committee Job Descriptions', 'Board'], ['Committee Lead Job Descriptions', 'Board'], ['Staff Job Descriptions', 'Staff / Board'], ['Onboarding Process for Each Committee', 'Committee leads'], ['Master Plan for House & Grounds', 'Board'], ['Recognition & Benefit Tiers for Volunteers', 'Board'], ['Safety & Emergency Procedures', ''], ['“Where to Find Things” (storage, signage, tools, supplies, etc.)', ''], ['Emergency Services Contact List (plumbing, electrical, pests, etc.)', ''], ['Technology & Equipment Guide (Wi-Fi, sound system, projector, etc.)', ''], ['Digital Resources', '']] },
  ] },

  // ---- Forms ----
  { id: 'f-volunteer', group: 'form', title: 'Volunteer Intake Form', blocks: [
    { t: 'h', text: 'Personal Information' }, { t: 'fields', items: ['Full Name', 'Phone Number', 'Email', 'Address', 'Date of Birth'] },
    { t: 'h', text: 'Emergency Contact Information' }, { t: 'fields', items: ['Primary Contact Name', 'Relationship', 'Phone Number'] },
    { t: 'h', text: 'Medical Information (Optional but Recommended)' }, { t: 'fields', items: ['Do you have any medical conditions we should be aware of? (e.g., asthma, diabetes, epilepsy)', 'Are you allergic to any medications or substances?', 'Do you require any special accommodations?'] },
    { t: 'note', text: 'For Office Use Only: Received by ____ · Processed Date ____' },
  ] },
  { id: 'f-waiver', group: 'form', title: 'Waiver & Release of Liability', blocks: [
    { t: 'note', text: 'North Star Historic Conservancy · P.O Box 1538, Grass Valley, CA 95945 · www.NorthStarHouse.org · 530-477-7126' },
    { t: 'p', text: 'Thank you for your generosity and willingness to volunteer at North Star Historic Conservancy! Your efforts help preserve history and create a welcoming space for the community. While we take every precaution to ensure a safe environment, we recognize that some volunteer activities may involve physical tasks, the use of tools or equipment, and outdoor conditions.' },
    { t: 'p', text: '**Waiver and Release of Liability:** By signing below, I acknowledge that I am voluntarily participating in these activities and accept responsibility for any risks, injuries, or damages that may arise. I understand that North Star Historic Conservancy, its directors, employees, and affiliates cannot be held liable for any accidents, injuries, illnesses, losses, or damages that may occur while volunteering. I release and discharge North Star Historic Conservancy from any and all claims, liabilities, or demands related to my volunteer work.' },
    { t: 'p', text: '**Medical Treatment Authorization:** In the unlikely event of an emergency, I authorize North Star Historic Conservancy representatives to provide or seek necessary medical care on my behalf if I am unable to do so myself. I understand that I am responsible for any associated medical costs.' },
    { t: 'p', text: '**Photo and Media Release:** I grant North Star Historic Conservancy permission to use photos or videos that include my image for promotional, educational, and historical documentation purposes.' },
    { t: 'p', text: '**Acknowledgment and Signature:** I have read and understand this waiver and release of liability and agree to its terms. I sign this document willingly and acknowledge its legal significance.' },
    { t: 'fields', items: ['Signature', 'Date', 'Printed Name'] },
  ] },
  { id: 'f-incident', group: 'form', title: 'Incident Report', blocks: [
    { t: 'fields', items: ['Name', 'Date', 'Individuals Involved (if applicable)', 'Date / Time of Incident', 'Location of Incident', 'Description of Incident (Please describe what happened in as much detail as possible)', 'Were there witnesses? Yes / No', 'List Names'] },
    { t: 'h', text: 'Requested Follow-Up (optional)' }, { t: 'check', items: ['No follow-up needed', 'Please forward to the Board', 'Please forward to Committee Lead', 'Other: ____'] },
  ] },
  { id: 'f-gift', group: 'form', title: 'Gift Inquiry Form', blocks: [
    { t: 'note', text: 'Donor Information & Gift Details' },
    { t: 'fields', items: ['Donor Name', 'Contact Info', 'Date of Offer', 'Item(s) Being Offered', 'Known History or Provenance (Origin, prior owners, connection to North Star House)', 'Preferred Timeline for Response or Transfer', 'Special Considerations or Wishes (Display preferences, acknowledgments, etc.)', 'Permission to acknowledge gift publicly? Yes / No', 'If the item is later unused, would you prefer it be: Returned to you / Donated or sold at our discretion', 'Any Additional Notes', 'Signature'] },
  ] },
  { id: 'f-board', group: 'form', title: 'Submission to Board Form', blocks: [
    { t: 'note', text: 'North Star House – Board Submission Form' },
    { t: 'fields', items: ['Submission Topic', 'Description', 'Supporting People or Organizations'] },
    { t: 'h', text: 'This idea includes… (check all that apply)' }, { t: 'check', items: ['Outside vendors or business connections', 'Selling goods or services', 'An event open to the public', 'Use of the house or grounds', 'Volunteers or staff time', 'NSH supplies, equipment, or marketing support', 'Other'] },
    { t: 'fields', items: ['Requested Location or Date (if any)', 'Are There Any Costs or Income Involved?'] },
    { t: 'h', text: 'What Do You Need from the Board?' }, { t: 'check', items: ['Approval to move forward', 'Feedback or suggestions', 'Just sharing the idea (no action needed)', 'Other'] },
  ] },
  { id: 'f-reimb', group: 'form', title: 'Reimbursement Form', blocks: [
    { t: 'note', text: 'North Star House Reimbursement Form · Attach itemized receipts. Receipts must be submitted within 60 days.' },
    { t: 'fields', items: ['Name', 'Date', 'List expenses: Description and Amount (seven lines)', 'TOTAL', 'Signature'] },
  ] },
  { id: 'f-inkind-sponsor', group: 'form', title: 'In-Kind Sponsorship Documentation Form', blocks: [
    { t: 'fields', items: ['Sponsor Name', 'Main Contact', 'Phone Number', 'Email Address', 'Mailing Address', 'In-Kind Donation Description', 'Estimated Fair Market Value', 'Area Supported (e.g restoration, events, interiors, grounds, etc)', 'Date Received', 'NSH Contact', 'Sponsor Level / Benefits', 'Acknowledgment Letter Sent: Yes / No  Date'] },
  ] },
  { id: 'f-sponsor', group: 'form', title: 'Sponsorship Documentation Form', blocks: [
    { t: 'fields', items: ['Sponsor Name', 'Main Contact', 'Phone Number', 'Email Address', 'Mailing Address', 'NSH Contact', 'Donation Amount', 'Date Received', 'Sponsor Level / Benefits', 'Acknowledgment Letter Sent: Yes / No  Date'] },
  ] },
  { id: 'f-inkind-work', group: 'form', title: 'In-Kind Work & Materials Donation Form', blocks: [
    { t: 'note', text: 'Titled “In-Kind Donation Documentation Form” on the printed copy.' },
    { t: 'fields', items: ['Name', 'In-Kind Donation Description', 'Estimated Fair Market Value', 'Area Supported (e.g restoration, events, interiors, grounds, etc)', 'Date Given', 'Acknowledgment Letter Sent: Yes / No  Date'] },
  ] },
  { id: 'f-creative', group: 'form', title: 'Creative Rentals Inquiry Form', blocks: [
    { t: 'note', text: 'Bring your creativity to life - become part of the programs shaping our community.' },
    { t: 'fields', items: ['Name', 'Email', 'Phone Number', 'Business / Class / Creative Area', 'Description'] },
    { t: 'h', text: 'This would include… (check all that apply)' }, { t: 'check', items: ['Materials that may leave impact or require special cleanup (paint, debris, stains, etc.)', 'Strong smells or fumes', 'Tools or equipment requiring electricity', 'Alcohol (day use permit required)', 'Large equipment or setups', 'Use of sinks or water access', 'NSH supplies or equipment (tables, chairs, support)'] },
    { t: 'fields', items: ['Please explain anything checked', 'Are you interested in our Creative Rental Volunteer Exchange Program? (16 volunteer hours in exchange for a 2-hour weekday rental slot - Monday or Wednesday) Yes / No'] },
    { t: 'h', text: 'Areas of interest for volunteering' }, { t: 'check', items: ['Restoration', 'Landscaping', 'Events', 'Docent Tours', 'Maintenance', 'Fundraising', 'Grants', 'Admin / Office', 'Wherever Needed'] },
  ] },
  { id: 'f-brick', group: 'form', title: 'Brick Order Form', blocks: [
    { t: 'note', text: 'Help Us Bring History Back to Life - Brick by Brick' },
    { t: 'p', text: 'North Star House stands as a testament to resilience, vision, and community spirit in Nevada County. Designed in 1905 by the legendary architect Julia Morgan, the house was more than just a home: it was a gathering space and a beacon of innovation. For decades, North Star House thrived and was a vital part of local culture. But time was not kind to this historic treasure.' },
    { t: 'p', text: 'As mining declined and ownership changed hands, North Star House fell into neglect. For years, the house stood on the brink of destruction. But where some saw decay, others saw potential. A dedicated group of local volunteers rallied to save North Star House, igniting a movement to restore it to its former glory. Today, it once again serves as a place where history is honored, creativity is nurtured, and community thrives. East Lawn, Courtyard, and Circular Drive — transforming these spaces into vibrant areas for community gatherings and celebration. **Now, we invite you to be part of its next chapter.**' },
    { t: 'p', text: '**Become a Part of North Star House History by purchasing a custom-engraved brick.** Your brick will be set in stone and proudly displayed on-site as a tribute to your support.' },
    { t: 'h', text: 'Choose Your Legacy Brick' },
    { t: 'p', text: 'Honor a loved one, celebrate a milestone, or simply show your support for the future of the North Star House.' },
    { t: 'ul', items: ['4” x 8” Brick – $300 donation (includes up to 3 lines of custom text)', '8” x 8” Brick – $1,000 donation (includes up to 6 lines of custom text)', '1” x 3” Mini Replica Brick – $15', '3” x 3” Mini Replica Brick – $20 (replica bricks may only be purchased with purchase of a full-size brick)'] },
    { t: 'p', text: '**To Order:** Visit NorthStarHouse.org/support or scan the QR Code or fill out the order form. Please mail the completed order and check to: The North Star Historic Conservancy at P.O Box 1538, Grass Valley, CA 95945.' },
    { t: 'h', text: 'Order form' },
    { t: 'fields', items: ['Name', 'Telephone', 'E-mail', 'Address', 'City, State, Zip', 'Your Engraved Message – 3 lines of text, 20 characters per line (including spaces and punctuation). Lines 4–6 are for 8” x 8” bricks only.'] },
  ] },
];

// ---- search + rendering helpers ----
const strip = (s) => String(s || '').replace(/⟦.*?⟧/g, '').replace(/\*\*/g, '');
function blockText(b) {
  switch (b.t) {
    case 'p': case 'h': case 'h2': case 'h3': case 'note': return strip(b.text);
    case 'ul': case 'check': return flatItems(b.items).join(' ');
    case 'fields': return b.items.join(' ');
    case 'table': return b.head.join(' ') + ' ' + b.rows.map(r => r.join(' ')).join(' ');
    case 'brole': return b.name + ' ' + b.intro.join(' ') + ' ' + b.sections.map(x => x.label + ' ' + x.body.map(y => Array.isArray(y) ? y.join(' ') : y).join(' ')).join(' ');
    case 'role': return b.name + ' ' + b.fields.join(' ') + ' ' + (b.values ? Object.values(b.values).join(' ') : '');
    case 'faq': return b.q + ' ' + strip(b.a);
    case 'quote': return b.paras.join(' ');
    case 'arrows': return b.items.map(i => i.join(' ')).join(' ');
    case 'tbd': return 'to be completed';
    default: return '';
  }
}
function flatItems(items) { return (items || []).flatMap(i => typeof i === 'string' ? [strip(i)] : [strip(i.text), ...flatItems(i.sub)]); }
const sectionText = (s) => (s.title + ' ' + s.blocks.map(blockText).join(' ')).toLowerCase();

function Hl({ text, q }) {
  const s = String(text == null ? '' : text);
  if (!q) return <>{s}</>;
  const parts = s.split(new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'));
  return <>{parts.map((p, i) => i % 2 ? <mark key={i} style={{ background: '#f6e3a8', color: 'inherit', padding: 0, borderRadius: 2 }}>{p}</mark> : p)}</>;
}
// **bold** inline
function Rich({ text, q }) {
  // **bold** shows in gold; ⟦source⟧ is a small grey note, used for where a point comes from (e.g. bylaw section numbers).
  const parts = String(text || '').split(/(\*\*.+?\*\*|⟦.+?⟧)/g);
  return <>{parts.map((p, i) => {
    if (p.startsWith('**') && p.endsWith('**') && p.length > 4) return <strong key={i} style={{ color: GOLD, fontWeight: 700 }}><Hl text={p.slice(2, -2)} q={q} /></strong>;
    if (p.startsWith('⟦') && p.endsWith('⟧')) return <span key={i} style={{ fontSize: 11.5, color: '#a89f8e', fontWeight: 400, marginLeft: 6, whiteSpace: 'nowrap' }}>{p.slice(1, -1)}</span>;
    return <Hl key={i} text={p} q={q} />;
  })}</>;
}
const para = { margin: '0 0 12px', fontSize: 16.5, lineHeight: 1.65, color: '#33302b' };
const tbdStyle = { display: 'inline-block', color: '#a89f8e', fontStyle: 'italic', fontSize: 13, background: '#f6f1e8', borderRadius: 5, padding: '1px 8px', margin: '0 0 12px' };

function Items({ items, q, box, level = 0 }) {
  return <ul style={{ margin: level ? '4px 0 4px' : '0 0 14px', paddingLeft: level ? 22 : 4, listStyle: 'none' }}>
    {items.map((it, i) => {
      const text = typeof it === 'string' ? it : it.text, sub = typeof it === 'string' ? null : it.sub;
      return <li key={i} style={{ fontSize: 16.5, lineHeight: 1.6, color: '#33302b', margin: level ? '3px 0' : 0, padding: level ? 0 : '8px 0', borderTop: (!level && i > 0) ? '1px solid rgba(191,159,90,0.25)' : 'none', display: 'flex', gap: 9, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <span style={{ color: GOLD, flexShrink: 0, fontSize: box ? 13 : 9 }}>{box ? '☐' : level ? '○' : '●'}</span>
        <span style={{ flex: 1, minWidth: 0 }}><Rich text={text} q={q} />{sub && <Items items={sub} q={q} box={box} level={level + 1} />}</span>
      </li>;
    })}
  </ul>;
}

// Prints one section on its own: copies it into a hidden frame (print button left out) and opens the print dialog.
function printSection(id, title) {
  const el = document.getElementById('og-' + id);
  if (!el) return;
  const clone = el.cloneNode(true);
  clone.querySelectorAll('[data-noprint]').forEach(n => n.remove());
  const fr = document.createElement('iframe');
  fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(fr);
  const d = fr.contentWindow.document;
  d.open();
  d.write('<!doctype html><html><head><meta charset="utf-8"><title>' + String(title || 'Form').replace(/</g, '&lt;') + '</title><style>@page{margin:0.7in}body{margin:0;font-family:"Segoe UI",Arial,sans-serif;color:#33302b}section{border:0 !important}a{color:inherit;text-decoration:none}</style></head><body>' + clone.outerHTML + '</body></html>');
  d.close();
  setTimeout(() => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) {} setTimeout(() => fr.remove(), 1500); }, 250);
}
// Renders a list of blocks with a faint gold line between neighbours (not after a heading, and not around blocks that draw their own rules).
function Blocks({ blocks, q }) {
  const SELF = ['h', 'h2', 'h3', 'ref', 'rule', 'role', 'brole', 'tbd'];
  return <>{blocks.map((b, i) => {
    const prev = blocks[i - 1];
    const line = i > 0 && SELF.indexOf(b.t) < 0 && prev && ['h', 'h2', 'h3', 'rule'].indexOf(prev.t) < 0;
    const el = <Block b={b} q={q} />;
    return line ? <div key={i} style={{ borderTop: '1px solid rgba(191,159,90,0.35)', paddingTop: 14 }}>{el}</div> : <React.Fragment key={i}>{el}</React.Fragment>;
  })}</>;
}
function Block({ b, q, sep }) {
  switch (b.t) {
    case 'p': return <p style={sep ? { ...para, paddingBottom: 14, borderBottom: '1px solid rgba(191,159,90,0.35)', marginBottom: 16 } : para}><Rich text={b.text} q={q} /></p>;
    case 'h': return <h3 style={{ margin: '20px 0 8px', fontSize: 18, fontFamily: SERIF, color: '#1f1c18', fontWeight: 700 }}><Hl text={b.text} q={q} /></h3>;
    case 'h2': return <h3 style={{ margin: '40px 0 12px', paddingTop: 22, borderTop: '1px solid #e6dcc6', fontSize: 25, fontFamily: SERIF, color: '#1f1c18', fontWeight: 700 }}><Hl text={b.text} q={q} /></h3>;
    case 'h3': return <h4 style={{ margin: '20px 0 6px', fontSize: 16.5, fontFamily: SERIF, color: '#6f5630', fontWeight: 700, letterSpacing: 0.3 }}><Hl text={b.text} q={q} /></h4>;
    case 'ref': return <div style={{ fontSize: 11.5, color: '#a89f8e', fontStyle: 'italic', margin: '2px 0 10px' }}>{b.text}</div>;
    case 'rule': return <div style={{ borderTop: '1px solid #d9cfb9', margin: '34px 0 20px' }} />;
    case 'note': return <p style={{ ...para, fontStyle: 'italic', color: '#6b6355' }}><Rich text={b.text} q={q} /></p>;
    case 'tbd': return <div><span style={tbdStyle}>To be completed</span></div>;
    case 'ul': return <Items items={b.items} q={q} />;
    case 'check': return <Items items={b.items} q={q} box />;
    case 'fields': return <div style={{ margin: '0 0 14px', border: '1px solid #ece5d8', borderRadius: 8, overflow: 'hidden' }}>
      {b.items.map((f, i) => <div key={i} style={{ padding: '8px 12px', fontSize: 15.5, color: '#4a453e', borderTop: i ? '1px solid #f1ebdf' : 'none', background: i % 2 ? '#fdfbf7' : '#fff' }}><Hl text={f} q={q} /></div>)}
    </div>;
    case 'brole': return <div style={{ display: 'flex', flexWrap: 'wrap', gap: '18px 36px', borderTop: '1px solid #d9cfb9', padding: '26px 4px' }}>
      <div style={{ flex: '0 0 310px', maxWidth: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 50, height: 50, borderRadius: 14, background: '#f1e9dc', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Icon kind={b.icon} size={24} color="#8a6d3b" /></div>
          <h3 style={{ margin: 0, fontFamily: SERIF, fontSize: 21, fontWeight: 700, color: '#1f1b16', lineHeight: 1.25, whiteSpace: 'nowrap' }}><Hl text={b.name} q={q} /></h3>
        </div>
      </div>
      <div style={{ flex: '1 1 320px', minWidth: 0 }}>
        {b.intro.map((t, i) => <p key={i} style={{ ...para, fontSize: 16.5, color: '#3a362f' }}><Rich text={t} q={q} /></p>)}
        {b.sections.map((sec, i) => <div key={i} style={{ margin: '0 0 14px', paddingTop: 14, borderTop: '1px solid #f0ebe0' }}>
          <div style={{ ...FIELD_LABEL, marginBottom: 8, color: '#8a7e6b' }}>{sec.label}</div>
          {sec.body.map((x, k) => Array.isArray(x) ? <Items key={k} items={x} q={q} /> : <p key={k} style={{ ...para, fontSize: 16 }}><Rich text={x} q={q} /></p>)}
        </div>)}
        {b.refs && <div style={{ fontSize: 11.5, color: '#a89f8e', fontStyle: 'italic', marginTop: 4 }}>Bylaw references: {b.refs}</div>}
      </div>
    </div>;
    case 'role': return <div style={{ margin: 0, padding: '16px 0 6px', borderTop: '1px solid #e6dcc6' }}>
      <div style={{ fontWeight: 700, fontSize: 20, color: '#1f1c18', fontFamily: SERIF, marginBottom: 8 }}><Hl text={b.name} q={q} /></div>
      {b.fields.map((f, i) => <div key={i} style={{ margin: '0 0 12px' }}>
        <div style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: 1.3, color: '#8a7e6b', textTransform: 'uppercase', marginBottom: 3 }}><Hl text={f} q={q} /></div>
        {b.values && b.values[f] ? <div style={{ fontSize: 16, lineHeight: 1.65, color: '#33302b' }}><Rich text={b.values[f]} q={q} /></div> : <span style={{ color: '#a89f8e', fontStyle: 'italic', fontSize: 13 }}>to be completed</span>}
      </div>)}
    </div>;
    case 'faq': return <div style={{ margin: '0 0 16px' }}>
      <div style={{ fontWeight: 700, fontSize: 16.5, fontFamily: SERIF, color: '#1f1c18', marginBottom: 4 }}><Hl text={b.q} q={q} /></div>
      <div style={{ ...para, display: 'flex', gap: 9, margin: 0 }}><span style={{ color: GOLD }}>★</span><span><Rich text={b.a} q={q} /></span></div>
    </div>;
    case 'quote': return <div style={{ margin: '0 0 14px', padding: '4px 16px', background: '#fbf8f2', borderLeft: '3px solid #e6dcc6', borderRadius: 4 }}>{b.paras.map((p, i) => <p key={i} style={para}><Hl text={p} q={q} /></p>)}</div>;
    case 'arrows': return <ul style={{ margin: '0 0 14px', padding: 0, listStyle: 'none' }}>{b.items.map((it, i) => <li key={i} style={{ fontSize: 16.5, lineHeight: 1.6, color: '#33302b', margin: '3px 0', display: 'flex', gap: 9 }}><span style={{ color: GOLD }}>➔</span><span><Hl text={it[0]} q={q} />{it[1] && <em style={{ color: '#8a8272' }}> ({it[1]})</em>}</span></li>)}</ul>;
    case 'table': {
      const widths = b.head.length === 3 ? ['38%', '22%', '40%'] : ['34%', '66%'];
      const cell = (c, j) => {
        const parts = String(c).split(/\s+·\s+/);
        if (j !== b.head.length - 1 || parts.length < 2) return <Hl text={c} q={q} />;
        return <>{parts.map((x, k) => /@/.test(x) ? <div key={k} style={{ marginBottom: 2 }}><a href={'mailto:' + x.trim()} style={{ color: GOLD, textDecoration: 'none', wordBreak: 'break-all' }}><Hl text={x} q={q} /></a></div> : /^[\d\s().+-]{7,}$/.test(x.trim()) ? <div key={k} style={{ color: '#6b6355', whiteSpace: 'nowrap' }}><Hl text={x} q={q} /></div> : <div key={k}><Hl text={x} q={q} /></div>)}</>;
      };
      return <div style={{ overflowX: 'auto', margin: '4px 0 18px' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 16, tableLayout: 'fixed', minWidth: 560 }}>
        <thead><tr>{b.head.map((h, i) => <th key={i} style={{ width: widths[i] || 'auto', textAlign: 'left', padding: '10px 14px 10px 4px', borderTop: '2px solid #bf9f5a', borderBottom: '1px solid #d9cfb9', fontSize: 11.5, fontWeight: 700, letterSpacing: 1.3, textTransform: 'uppercase', color: '#8a7e6b' }}>{h}</th>)}</tr></thead>
        <tbody>{b.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} style={{ padding: '14px 14px 14px 4px', borderBottom: '1px solid #ece5d6', verticalAlign: 'top', lineHeight: 1.5, color: j === 1 ? '#1f1b16' : '#33302b', fontWeight: j === 1 ? 600 : 400 }}>{cell(c, j)}</td>)}</tr>)}</tbody>
      </table></div>;
    }
    default: return null;
  }
}

// Chapters group the guide's sections for the contents list and the "Chapter 01 — ..." labels (forms are their own last chapter).
const CHAPTERS = [
  { n: '01', title: 'Our Organization', ids: ['overview', 'mission', 'pillars'] },
  { n: '02', title: 'People & Structure', ids: ['structure', 'areas', 'committees', 'together'] },
  { n: '03', title: 'Governance', ids: ['governance', 'bylaws', 'guidelines'] },
  { n: '04', title: 'Messaging & FAQ', ids: ['messaging', 'pillar-messaging', 'faq'] },
  { n: '05', title: 'Gifts & What\u2019s Next', ids: ['gift', 'coming'] },
];
const SHORT = { mission: 'Mission & Vision', guidelines: 'Volunteer & Staff Guidelines', gift: 'Gift Acceptance Protocol', 'pillar-messaging': 'Pillar Support Messaging' };
const SANS = "'Lato', 'Nunito', 'Segoe UI', system-ui, sans-serif";

// Operational Areas and Committees read as one card per area/committee: icon tile + name (and meeting time as a chip),
// then the description, the lead, responsibilities and any roles.
const CARD_SECTIONS = new Set(['areas', 'committees']);
const ICON_PATHS = {
  hammer: ['m15 12-8.373 8.373a1 1 0 1 1-3-3L12 9', 'm18 15 4-4', 'm21.5 11.5-1.914-1.914A2 2 0 0 1 19 8.172V7l-2.26-2.26a6 6 0 0 0-4.202-1.756L9 2.96l.92.82A6.18 6.18 0 0 1 12 8.4V10l2 2h1.172a2 2 0 0 1 1.414.586L18.5 14.5'],
  leaf: ['M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z', 'M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12'],
  sofa: ['M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3', 'M2 11v5a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v2H6v-2a2 2 0 0 0-4 0Z', 'M4 18v2', 'M20 18v2'],
  megaphone: ['m3 11 18-5v12L3 14v-3z', 'M11.6 16.8a3 3 0 1 1-5.8-1.6'],
  key: ['m21 2-9.6 9.6', 'm15.5 7.5 3 3L22 7l-3-3', 'M13 15.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0Z'],
  calendar: ['M8 2v4', 'M16 2v4', 'M3 10h18', 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'],
  compass: ['M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z', 'm16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z'],
  briefcase: ['M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16', 'M4 6h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z'],
  heart: ['M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z'],
  users: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
  book: ['M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20'],
  dollar: ['M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z', 'M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8', 'M12 18V6'],
  star: ['m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z'],
  clock: ['M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z', 'M12 6v6l4 2'],
};
function iconKind(title) {
  const t = String(title).toLowerCase();
  if (/restor|construct/.test(t)) return 'hammer';
  if (/garden|ground/.test(t)) return 'leaf';
  if (/interior/.test(t)) return 'sofa';
  if (/market|communic/.test(t)) return 'megaphone';
  if (/venue/.test(t)) return 'key';
  if (/event/.test(t)) return 'calendar';
  if (/planning/.test(t)) return 'compass';
  if (/executive/.test(t)) return 'briefcase';
  if (/develop|fundrais/.test(t)) return 'heart';
  if (/docent/.test(t)) return 'users';
  if (/histor/.test(t)) return 'book';
  return 'star';
}
function Icon({ kind, size = 24, color = GOLD }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{(ICON_PATHS[kind] || ICON_PATHS.star).map((d, i) => <path key={i} d={d} />)}</svg>;
}
const FIELD_LABEL = { fontSize: 11.5, fontWeight: 700, letterSpacing: 1.4, color: '#a8884f', textTransform: 'uppercase', fontFamily: SANS };

function AreaCards({ blocks, q }) {
  const pre = [], groups = [], after = [];
  let cur = null;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.t === 'h') { cur = { title: b.text, desc: null, fields: [], roles: [], rest: [] }; groups.push(cur); continue; }
    if (!cur) { pre.push(b); continue; }
    if (b.t === 'role') { cur.roles.push(b); continue; }
    if (b.t === 'p') {
      const m = b.text.match(/^\*\*(.+?):\*\*\s*([\s\S]*)$/);
      if (m) {
        if (/^committee reporting/i.test(m[1])) { after.push(b); continue; }
        const tbd = !m[2].trim() && blocks[i + 1] && blocks[i + 1].t === 'tbd';
        if (tbd) i++;
        cur.fields.push({ label: m[1], value: m[2].trim(), tbd });
      } else if (!cur.desc) cur.desc = b.text; else cur.rest.push(b);
      continue;
    }
    cur.rest.push(b);
  }
  const GREY = '#7a7060';
  const lbl = { fontSize: 11.5, fontWeight: 700, letterSpacing: 1.3, color: '#8a7e6b', textTransform: 'uppercase', fontFamily: SANS, marginBottom: 6 };
  return <div>
    <Blocks blocks={pre} q={q} />
    {groups.map((g, gi) => {
      const sm = g.title.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
      const name = sm ? sm[1] : g.title, when = sm ? sm[2] : '';
      const lead = g.fields.find(f => /^lead$/i.test(f.label));
      const others = g.fields.filter(f => f !== lead);
      const isCommittee = /committee/i.test(g.title);
      const leadText = lead && lead.value ? lead.value.replace(/\s+[-–]\s+/, ' · ') + (/·/.test(lead.value.replace(/\s+[-–]\s+/, ' · ')) ? '' : ' · ' + (isCommittee ? 'Chair' : 'Area Lead')) : '';
      return <div key={gi} style={{ display: 'flex', flexWrap: 'wrap', gap: '18px 40px', borderTop: '1px solid #d9cfb9', padding: '26px 4px', margin: 0 }}>
        <div style={{ flex: '0 0 300px', maxWidth: '100%' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ width: 54, height: 54, borderRadius: 14, background: '#f1e9dc', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Icon kind={iconKind(g.title)} size={26} color="#8a6d3b" /></div>
            <div style={{ minWidth: 0 }}>
              <h3 style={{ margin: 0, fontFamily: SERIF, fontSize: 20, fontWeight: 700, color: '#1f1b16', lineHeight: 1.25 }}><Hl text={name} q={q} /></h3>
              {lead && (lead.tbd || !lead.value ? <div style={{ fontSize: 15.5, color: GREY, marginTop: 3 }}>Lead to be assigned</div> : <div style={{ fontSize: 15.5, color: GREY, marginTop: 3 }}><Hl text={leadText} q={q} /></div>)}
            </div>
          </div>
          {when && <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 14, fontSize: 15.5, color: GREY }}><Icon kind="calendar" size={18} color="#8a7e6b" /><span><Hl text={when} q={q} /></span></div>}
        </div>
        <div style={{ flex: '1 1 380px', minWidth: 0 }}>
          {g.desc && <p style={{ ...para, fontSize: 16.5, color: '#3a362f', marginBottom: others.length || g.roles.length ? 16 : 0 }}><Rich text={g.desc} q={q} /></p>}
          {others.map((f, fi) => <div key={fi} style={{ margin: '0 0 14px', paddingTop: 14, borderTop: '1px solid #f0ebe0' }}>
            <div style={lbl}>{f.label}</div>
            {f.tbd || !f.value ? <span style={tbdStyle}>To be completed</span> : <div style={{ fontSize: 16, lineHeight: 1.65, color: '#4a443b' }}><Rich text={f.value} q={q} /></div>}
          </div>)}
          {g.roles.length > 0 && <div style={{ paddingTop: 14, borderTop: '1px solid #f0ebe0' }}>
            <div style={lbl}>Roles</div>
            <div>
              {g.roles.map((r, ri) => <div key={ri} style={{ padding: '11px 0', borderTop: ri ? '1px solid #f0ebe0' : 'none' }}>
                <div style={{ fontFamily: SERIF, fontWeight: 700, fontSize: 17, color: '#1f1b16', marginBottom: 3 }}><Hl text={r.name} q={q} /></div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 22px' }}>{r.fields.map((f, k) => <span key={k} style={{ fontSize: 14, color: GREY }}>{f}: <span style={{ color: '#a89f8e', fontStyle: 'italic', fontSize: 12.5 }}>to be completed</span></span>)}</div>
              </div>)}
            </div>
          </div>}
          {g.rest.map((b, i) => <Block key={i} b={b} q={q} />)}
        </div>
      </div>;
    })}
    {groups.length > 0 && <div style={{ borderTop: '1px solid #d9cfb9', marginBottom: 18 }} />}
    {after.map((b, i) => <Block key={'a' + i} b={b} q={q} />)}
  </div>;
}

export function OrgGuideView() {
  const [query, setQuery] = React.useState('');
  const [active, setActive] = React.useState('overview');
  const [wide, setWide] = React.useState(typeof window === 'undefined' ? true : window.innerWidth >= 860);
  const scrollRef = React.useRef(null);
  React.useEffect(() => { const f = () => setWide(window.innerWidth >= 860); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  const q = query.trim();
  const byId = React.useMemo(() => Object.fromEntries(GUIDE.map(s => [s.id, s])), []);
  const texts = React.useMemo(() => Object.fromEntries(GUIDE.map(s => [s.id, sectionText(s)])), []);
  const formIds = GUIDE.filter(s => s.group === 'form').map(s => s.id);
  const chapters = React.useMemo(() => CHAPTERS.concat([{ n: '06', title: 'Forms', ids: formIds }]).map(c => ({ ...c, secs: c.ids.map(id => byId[id]).filter(Boolean) })), [byId, formIds.join('|')]);
  const match = (sec) => !q || texts[sec.id].includes(q.toLowerCase());
  const hits = (sec) => q ? (texts[sec.id].split(q.toLowerCase()).length - 1) : 0;
  const shownChapters = chapters.map(c => ({ ...c, secs: c.secs.filter(match) })).filter(c => c.secs.length);
  const shownCount = shownChapters.reduce((a, c) => a + c.secs.length, 0);
  const flat = shownChapters.flatMap(c => c.secs);
  function jump(id) {
    const box = scrollRef.current, el = document.getElementById('og-' + id);
    if (box && el) { box.scrollTo({ top: el.offsetTop - 12, behavior: 'smooth' }); setActive(id); }
  }
  function onScroll() {
    const box = scrollRef.current; if (!box) return;
    let cur = flat.length ? flat[0].id : null;
    for (const sec of flat) { const el = document.getElementById('og-' + sec.id); if (el && el.offsetTop - 40 <= box.scrollTop) cur = sec.id; }
    if (cur && cur !== active) setActive(cur);
  }
  const titleOf = (sec) => SHORT[sec.id] || sec.title;
  const inputWrap = <div style={{ position: 'relative' }}>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8a7e6b" strokeWidth="2" strokeLinecap="round" style={{ position: 'absolute', left: 14, top: 14 }}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
    <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Find in document" style={{ width: '100%', boxSizing: 'border-box', padding: '12px 32px 12px 38px', border: '1px solid #e0d8cc', borderRadius: 12, fontSize: 15, background: '#fff', fontFamily: SERIF, color: '#3a332a', outline: 'none' }} />
    {query && <button type="button" onClick={() => setQuery('')} title="Clear search" style={{ position: 'absolute', right: 6, top: 8, background: 'none', border: 'none', fontSize: 18, color: '#999', cursor: 'pointer', padding: '2px 8px' }}>×</button>}
  </div>;
  const toc = <>
    <div style={{ fontSize: 19, fontWeight: 700, color: '#7d6039', letterSpacing: 1.5, margin: '22px 4px 8px', fontFamily: SERIF }}>CONTENTS</div>
    {shownChapters.length === 0 && <div style={{ fontSize: 13.5, color: '#8a7e6b', padding: '8px 6px' }}>No sections match “{q}”.</div>}
    {shownChapters.map(c => <div key={c.n} style={{ marginBottom: 6 }}>
      <div style={{ fontSize: 16, fontWeight: 700, color: '#8a6d3b', padding: '9px 6px 5px', fontFamily: SERIF }}>{c.n} {c.title}</div>
      {c.secs.map(sec => {
        const on = active === sec.id;
        return <button key={sec.id} type="button" onClick={() => jump(sec.id)} style={{ display: 'flex', width: '100%', alignItems: 'baseline', textAlign: 'left', background: on ? '#efe3d0' : 'none', border: 'none', borderRadius: 10, padding: '9px 12px', margin: '1px 0', fontSize: 16.5, fontWeight: on ? 700 : 400, color: on ? '#7d6039' : '#4a443b', cursor: 'pointer', fontFamily: SERIF }}
          onMouseEnter={e => { if (!on) e.currentTarget.style.background = '#f3ece0'; }} onMouseLeave={e => { if (!on) e.currentTarget.style.background = 'none'; }}>
          <span style={{ flex: 1 }}>{titleOf(sec)}</span>{q && <span style={{ fontSize: 11.5, color: '#8a6d3b', fontWeight: 700 }}>{hits(sec)}</span>}
        </button>;
      })}
    </div>)}
  </>;
  const body = <div ref={scrollRef} onScroll={onScroll} style={{ position: 'relative', flex: 1, minWidth: 0, height: wide ? 'calc(100vh - 140px)' : 'auto', minHeight: 420, overflowY: wide ? 'auto' : 'visible', background: '#fff', border: '1px solid #e6dfd3', borderRadius: 14, boxShadow: '0 1px 6px rgba(60,45,20,0.06)' }}>
    <div style={{ fontFamily: SANS, paddingBottom: 80 }}>
      <header style={{ borderBottom: '1px solid #bdb4a6' }}>
        <div style={{ maxWidth: 1320, margin: '0 auto', textAlign: 'center', padding: wide ? '48px 48px 30px' : '28px 18px 24px' }}>
          <h1 style={{ margin: '4px 0 0', fontSize: 46, fontWeight: 700, color: '#2d2a24', fontFamily: SERIF }}>Organizational Guide</h1>
          <div style={{ fontSize: 23, color: '#9a7b3e', margin: '12px 0 14px', fontFamily: SERIF, fontStyle: 'italic' }}>North Star Historic Conservancy</div>
          <div style={{ fontSize: 19, color: '#5a5246', fontFamily: SERIF }}>Internal Handbook</div>
        </div>
      </header>
      {shownCount === 0 ? <div style={{ padding: 30, textAlign: 'center', color: '#888', fontSize: 14.5 }}>Nothing in the guide matches. Try a shorter word.</div> :
        shownChapters.map(c => c.secs.map((sec, k) => <section key={sec.id} id={'og-' + sec.id} style={(k === 0 && !(flat[0] && flat[0].id === sec.id)) || (sec.group === 'form' && k > 0) ? { borderTop: '2px solid #bf9f5a' } : null}>
          <div style={{ position: 'relative', maxWidth: 1320, margin: '0 auto', padding: sec.group === 'form' ? (wide ? '34px 48px 30px' : '26px 18px 24px') : k === 0 ? (wide ? '36px 48px 30px' : '26px 18px 24px') : (wide ? '8px 48px 30px' : '6px 18px 24px') }}>
            {sec.group === 'form' && <button type="button" data-noprint="1" onClick={() => printSection(sec.id, sec.title)} title="Print this form" style={{ position: 'absolute', top: wide ? 30 : 22, right: wide ? 48 : 18, display: 'inline-flex', alignItems: 'center', gap: 7, padding: '8px 16px', background: '#fff', border: '1px solid #d9cfb9', borderRadius: 999, color: '#8a6d3b', fontSize: 13.5, fontWeight: 600, fontFamily: SANS, cursor: 'pointer' }}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9V3h12v6" /><rect x="3" y="9" width="18" height="9" rx="2" /><path d="M7 14h10v7H7z" /></svg>Print</button>}
            {k === 0 && <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: 2, color: '#a8884f', textTransform: 'uppercase', margin: '0 0 14px', fontFamily: SERIF }}>Chapter {c.n} — {c.title}</div>}
            <h2 style={{ margin: '0 0 14px', paddingRight: sec.group === 'form' ? 120 : 0, fontFamily: SERIF, fontSize: 36, fontWeight: 700, color: '#8a6d3b' }}><Hl text={sec.title} q={q} /></h2>
            {CARD_SECTIONS.has(sec.id) ? <AreaCards blocks={sec.blocks} q={q} /> : <Blocks blocks={sec.blocks} q={q} />}
          </div>
        </section>))}
    </div>
  </div>;
  return (
    <div style={{ width: '100%', boxSizing: 'border-box', background: '#f3f0ea', border: '1px solid #e8e1d4', borderRadius: 16, padding: wide ? 16 : 10 }}>
      {wide ? <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
        <nav aria-label="Guide contents" style={{ width: 330, flexShrink: 0, height: 'calc(100vh - 140px)', overflowY: 'auto', background: 'linear-gradient(180deg, #fbf9f5 0%, #f7f3ec 100%)', border: '1px solid #ebe4d6', borderRadius: 14, padding: '16px 14px 24px' }}>
          {inputWrap}{toc}
        </nav>
        {body}
      </div> : <div>
        <div style={{ marginBottom: 10 }}>{inputWrap}</div>
        {flat.length > 0 && <select value="" onChange={e => { if (e.target.value) jump(e.target.value); }} style={{ width: '100%', padding: '10px 12px', border: '1px solid #e0d8cc', borderRadius: 10, fontSize: 14.5, background: '#fff', marginBottom: 10, fontFamily: SANS }}>
          <option value="">Jump to a section…</option>{shownChapters.map(c => <optgroup key={c.n} label={c.n + ' ' + c.title}>{c.secs.map(sec => <option key={sec.id} value={sec.id}>{titleOf(sec)}</option>)}</optgroup>)}
        </select>}
        {body}
      </div>}
    </div>
  );
}
