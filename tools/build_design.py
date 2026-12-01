#!/usr/bin/env python3
"""Regenerate the app's design layer from the Homebase design file.

    python3 tools/build_design.py path/to/Applestar.dc.html

Writes:
  src/design/HomebaseView.jsx   – the design's markup as JSX (tools/dc2jsx.py)
  src/design/HomebaseLogic.js   – the design's view logic, patched so live data
                                  (props.data, from src/design/liveData.js)
                                  replaces the sample data
  src/design/design.css         – the design's global styles

Every patch must apply exactly once, so a changed design fails loudly here
instead of silently showing sample data.
"""
import re, subprocess, sys, os, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1]
OUT = os.path.join(ROOT, 'src', 'design')
html = open(SRC).read()

# ── Markup: hard-coded sample text → bindings ──────────────────────
TEXT = [
    ('Good morning, Jack. 5 things need you.', '{{td.greeting}}'),
    ('Monday, November 2', '{{td.dateLabel}}'),
    ('>Jack Tully<', '>{{sb.userName}}<'),
    ('>JT<', '>{{sb.userInitials}}<'),
]
# Lead drawer: bind the sample details and wire its buttons
TEXT += [
    ('{{lead.stage}} · Owner Jack Tully', '{{lead.stage}} · Owner {{lead.owner}}'),
    ('Left voicemail. Will follow up tomorrow.', '{{lead.act1}}'),
    ('Today · 9:42 AM', '{{lead.act1When}}'),
    ('Added to pipeline from referral source.', '{{lead.act2}}'),
    ('Yesterday · 4:15 PM', '{{lead.act2When}}'),
    ('2,100 sq ft</span>', '{{lead.sqft}}</span>'),
]
RX = [
    (r'(>)1(</span><span [^>]*>Days in stage)', r'\1{{lead.days}}\2'),
    (r'(Density</span><span [^>]*>)Medium(<)', r'\1{{lead.density}}\2'),
    (r'(aria-label="Lead details"[\s\S]*?<button )(style="[^"]*">Edit</button>)', r'\1onClick="{{lead.edit}}" \2'),
    (r'(<button )(style="[^"]*">Add note</button>)', r'\1onClick="{{lead.edit}}" \2'),
    (r'(<button )(style="[^"]*">Schedule consult</button>)', r'\1onClick="{{lead.edit}}" \2'),
]
for a, b in RX:
    html, k = re.subn(a, b, html, count=1)
    assert k == 1, f'markup regex not found: {a!r}'
for a, b in TEXT:
    assert html.count(a) == 1, f'markup patch not found once: {a!r} ({html.count(a)})'
    html = html.replace(a, b)

# ── Logic: sample arrays → live data when present ─────────────────
script = re.search(r'<script type="text/x-dc"[^>]*>([\s\S]*?)</script>', html).group(1)
P = [
    ('const s = this.state;', 'const s = this.state;\n    const LIVE = this.props.data || null;'),
    ('const TK = [', 'const TK = (LIVE && LIVE.TK) || ['),
    ('const EASYL = {', '''if (LIVE) { const C = LIVE.counts;
      navDef.forEach(d => { if (d[0] === 'today') d[2] = tkOpenTop ? String(tkOpenTop) : ''; if (C[d[0]] != null) d[2] = C[d[0]] ? String(C[d[0]]) : ''; });
      quickDef.forEach(d => { if (d[0] === 'inbox' || d[0] === 'supplies') d[2] = ''; }); }
    const EASYL = {'''),
    ('const sb = {', "const sb = { userName: LIVE ? LIVE.userName : 'Jack Tully', userInitials: LIVE ? LIVE.userInitials : 'JT',"),
    ('const leadsAll = [', 'const leadsAll = (LIVE && LIVE.leadsAll) || ['),
    ("const lead = lr || { name:'', type:'', stage:'', score:'', value:'' };",
     "const lead = lr ? { owner: 'Jack Tully', act1: 'Left voicemail. Will follow up tomorrow.', act1When: 'Today · 9:42 AM', act2: 'Added to pipeline from referral source.', act2When: 'Yesterday · 4:15 PM', sqft: '2,100 sq ft', density: 'Medium', ...lr, days: String(lr.days), edit: () => this.props.onAction && this.props.onAction('editLead', lr.id) } : { name:'', type:'', stage:'', score:'', value:'' };"),
    ("primaryAction: () => {", "primaryAction: () => { if (this.props.onAction && this.props.onAction('primary', s.page)) return;"),
    ('const projects = [', 'const projects = ((LIVE && LIVE.projects) || ['),
    ("].map(p => ({ ...p, dot: p.status === 'Scheduled'", "]).map(p => ({ ...p, dot: p.status === 'Scheduled' || p.status === 'Done'"),
    ('const EV = [', 'const EV = (LIVE && LIVE.EV) || ['),
    ('const evSel = EV.find(e => e.id === s.calSel) || EV[0];',
     "const evSel = EV.find(e => e.id === s.calSel) || EV[0] || { id: '', title: 'Nothing booked', k: 'meet', d: 0, time: '', addr: '', who: [], note: '' };"),
    ("num: String(2 + i), bg: i === 0", "num: String(LIVE ? new Date(LIVE.monday.getTime() + i * 864e5).getDate() : 2 + i), bg: i === (LIVE ? LIVE.td.todayIndex : 0)"),
    ("when: DOW[evSel.d] + ', Nov ' + (2 + evSel.d)",
     "when: DOW[evSel.d] + ', ' + (LIVE ? new Date(LIVE.monday.getTime() + evSel.d * 864e5).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'Nov ' + (2 + evSel.d))"),
    ('const CT = [', 'const CT = (LIVE && LIVE.CT) || ['),
    ('const ctSel = CT.find(c => c.id === s.ctSel) || CT[0];',
     "const ctSel = CT.find(c => c.id === s.ctSel) || CT[0] || { id: '', initials: '', name: 'No contacts yet', company: '', type: '', phone: '', email: '', goodFor: '', last: '', jobs: [], note: '' };"),
    ('const running = [', 'const running = (LIVE && LIVE.running) || ['),
    ('const LOADS = [4, 3, 8, 4, 5, 0, 0];', 'const LOADS = (LIVE && LIVE.LOADS) || [4, 3, 8, 4, 5, 0, 0];\n    const TI = LIVE ? LIVE.td.todayIndex : 0;'),
    ('const td = {', "const td = { greeting: LIVE ? LIVE.td.greeting : 'Good morning, Jack. 5 things need you.', dateLabel: LIVE ? LIVE.td.dateLabel : 'Monday, November 2',"),
    ("color: i === 0 ? sh.Leads.f", "color: i === TI ? sh.Leads.f"),
    ("labelStyle: i === 0 ? 'color:' + t.text1 + ';font-weight:600'", "labelStyle: i === TI ? 'color:' + t.text1 + ';font-weight:600'"),
    ("kinds: [['Leads',1],", "kinds: ((LIVE && LIVE.td.kinds) || [['Leads',1],"),
    ("['Money',1]].filter(([k, n]) => n > 0)", "['Money',1]]).filter(([k, n]) => n > 0)"),
    ("      next: [\n", "      next: ((LIVE && LIVE.td.next.map(x => [x.title, x.sub, x.btn, x.kind, x.phone && x.kind === 'Leads' ? () => { window.location.href = 'tel:' + x.phone; } : x.leadId && x.page === 'pipeline' ? () => this.setState({ page: 'pipeline', lead: x.leadId }) : go(x.page || 'tasks')])) || [\n"),
    ("].map(([title, sub, btn, k, fn], i) =>", "]).map(([title, sub, btn, k, fn], i) =>"),
    ("today: [['8:00','Tully estate, day 1 of 4'", "today: ((LIVE && LIVE.td.today) || [['8:00','Tully estate, day 1 of 4'"),
    ("'Leads']].map(([time, what, who, k])", "'Leads']]).map(([time, what, who, k])"),
    ("stats: [['Booked work','$18.4k']", "stats: ((LIVE && LIVE.td.stats) || [['Booked work','$18.4k']"),
    ("['Live in auctions','$4.8k']].map(", "['Live in auctions','$4.8k']]).map("),
    ('const CPROJ = [', 'const CPROJ = (LIVE && LIVE.CPROJ) || ['),
    ('const COFF = [', 'const COFF = (LIVE && LIVE.COFF) || ['),
    ('const cDate = (d) => new Date(2026, 10, 2 + wk * 7 + d);',
     'const cDate = (d) => LIVE ? new Date(LIVE.monday.getTime() + (wk * 7 + d) * 864e5) : new Date(2026, 10, 2 + wk * 7 + d);'),
    ('const NKE = s.nkEvents || [', 'const NKE = s.nkEvents || (LIVE ? [] : null) || ['),
    ('const NKP = [', 'const NKP = (LIVE && LIVE.NKP) || ['),
    ('const ST_PPL = [', 'const ST_PPL = (LIVE && LIVE.ST_PPL) || ['),
    ("      kpis: [\n        { label:'Active leads'", "      kpis: (LIVE && LIVE.kpis) || [\n        { label:'Active leads'"),
    ("projKpis: [ { value:'4', label:'Total projects' }", "projKpis: (LIVE && LIVE.projKpis) || [ { value:'4', label:'Total projects' }"),
    ("tabs: [ { id:'projects', label:'Projects', count: '4'", "tabs: [ { id:'projects', label:'Projects', count: LIVE ? String(LIVE.projects.length) : '4'"),
    ("whos: ['Everyone','Anne','Jen','Jack Tully'].map(w => ({ label: w === 'Jack Tully' ? 'Jack' : w,",
     "whos: (LIVE ? ['Everyone'].concat(LIVE.whos) : ['Everyone','Anne','Jen','Jack Tully']).map(w => ({ label: w === 'Everyone' ? w : w.split(' ')[0],"),
    ("add: () => this.setState({ tkAdded: (s.tkAdded || 0) + 1 }),",
     "add: () => (this.props.onAction ? this.props.onAction('addTask') : this.setState({ tkAdded: (s.tkAdded || 0) + 1 })),"),
]
for a, b in P:
    n = script.count(a)
    assert n == 1, f'logic patch not found once: {a[:70]!r} ({n})'
    script = script.replace(a, b)

script = script.replace('class Component extends DCLogic', 'export default class HomebaseLogic extends DCLogic')
open(os.path.join(OUT, 'HomebaseLogic.js'), 'w').write(
    "/* eslint-disable */\n// AUTO-GENERATED by tools/build_design.py from the Homebase design file.\n"
    "// Live data arrives as props.data (src/design/liveData.js).\nimport { DCLogic } from './DCLogic'\n" + script + '\n')

helmet = re.search(r'<helmet>([\s\S]*?)</helmet>', html).group(1)
styles = re.findall(r'<style[^>]*>([\s\S]*?)</style>', helmet)
open(os.path.join(OUT, 'design.css'), 'w').write('/* AUTO-GENERATED from the Homebase design (Applestar) */\n' + '\n'.join(styles))

# keys returned by renderVals (for the JSX destructure)
with tempfile.TemporaryDirectory() as tmp:
    lp = os.path.join(tmp, 'logic.cjs')
    open(lp, 'w').write("class DCLogic{constructor(p){this.props=p||{};this.state={}}setState(p){Object.assign(this.state,typeof p==='function'?p(this.state):p)}}\n"
                        + script.replace('export default class HomebaseLogic', 'class HomebaseLogic') + '\nmodule.exports=HomebaseLogic;')
    keys = subprocess.check_output(['node', '-e', f"const C=require({lp!r});console.log(Object.keys(new C({{}}).renderVals()).join(','))"]).decode().strip()
    os.makedirs('/tmp/dc', exist_ok=True)
    open('/tmp/dc/keys.txt', 'w').write(keys)
    hp = os.path.join(tmp, 'design.html')
    open(hp, 'w').write(html)
    subprocess.check_call(['python3', os.path.join(ROOT, 'tools', 'dc2jsx.py'), hp, os.path.join(OUT, 'HomebaseView.jsx')])
print('design rebuilt')
