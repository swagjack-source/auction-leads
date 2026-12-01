"""Convert an x-dc design template into a React JSX render function.

usage: dc2jsx.py design.html out.jsx
Output exports `renderDesign(v, css)` where v = renderVals() result.
"""
import sys, re, html, os

src = open(sys.argv[1]).read()
body = src.split('</helmet>', 1)[1]
tpl = body.split('<script type="text/x-dc"', 1)[0]
tpl = re.sub(r'</x-dc>[\s\S]*', '', tpl)

TOKEN = re.compile(r'<!--[\s\S]*?-->|<(/?)([a-zA-Z][\w:-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s>]+))?)*)\s*(/?)>|([^<]+)')
ATTR = re.compile(r'([^\s=>/]+)(?:\s*=\s*("([^"]*)"|\'([^\']*)\'|([^\s>]+)))?')

VOID = {'input', 'br', 'img', 'hr', 'meta', 'link', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse', 'stop', 'use'}
RENAME = {'class': 'className', 'for': 'htmlFor', 'stroke-width': 'strokeWidth', 'stroke-linecap': 'strokeLinecap',
          'stroke-linejoin': 'strokeLinejoin', 'fill-rule': 'fillRule', 'clip-rule': 'clipRule', 'stroke-dasharray': 'strokeDasharray',
          'stroke-dashoffset': 'strokeDashoffset', 'tabindex': 'tabIndex', 'viewbox': 'viewBox', 'readonly': 'readOnly',
          'maxlength': 'maxLength', 'colspan': 'colSpan', 'rowspan': 'rowSpan', 'autocomplete': 'autoComplete',
          'stop-color': 'stopColor', 'stop-opacity': 'stopOpacity', 'font-size': 'fontSize', 'font-weight': 'fontWeight',
          'text-anchor': 'textAnchor', 'dominant-baseline': 'dominantBaseline', 'fill-opacity': 'fillOpacity',
          'stroke-opacity': 'strokeOpacity', 'srcset': 'srcSet', 'crossorigin': 'crossOrigin', 'contenteditable': 'contentEditable',
          'spellcheck': 'spellCheck', 'autofocus': 'autoFocus', 'inputmode': 'inputMode', 'enterkeyhint': 'enterKeyHint'}
BIND = re.compile(r'\{\{([\s\S]+?)\}\}')


def expr_of(val):
    """attribute value → JS expression string"""
    m = re.fullmatch(r'\s*\{\{((?:(?!\}\})[\s\S])+)\}\}\s*', val)
    if m:
        return '__s(() => (' + m.group(1).strip() + '))'
    if '{{' in val:
        parts = BIND.split(val)
        out = '`'
        for i, p in enumerate(parts):
            if i % 2 == 0:
                out += p.replace('\\', '\\\\').replace('`', '\\`').replace('${', '\\${')
            else:
                out += '${__n(__s(() => (' + p.strip() + ')))}'
        return out + '`'
    return None


def attrs_jsx(tag, raw):
    out = []
    for m in ATTR.finditer(raw):
        name = m.group(1)
        val = m.group(3) if m.group(3) is not None else (m.group(4) if m.group(4) is not None else m.group(5))
        if name.startswith('hint-') or name in ('data-dc-script', 'data-props'):
            continue
        val = html.unescape(val) if val is not None else None
        if name == 'style':
            e = expr_of(val) or ('`' + val.replace('`', '\\`') + '`')
            out.append('style={__css(' + e + ')}')
            continue
        jname = RENAME.get(name, name)
        if name.lower().startswith('on') and len(name) > 2:
            jname = 'on' + name[2].upper() + name[3:]
            out.append(f'{jname}={{{expr_of(val) or "undefined"}}}')
            continue
        if tag in ('input', 'textarea', 'select') and name == 'value':
            jname = 'defaultValue'
        if tag in ('input',) and name == 'checked':
            jname = 'defaultChecked'
        if val is None:
            out.append(f'{jname}')
            continue
        e = expr_of(val)
        if e:
            if name.startswith('aria-') or name.startswith('data-'):
                out.append(f'{jname}={{__attr({e})}}')
            else:
                out.append(f'{jname}={{__attr({e})}}')
        else:
            out.append(f'{jname}={jsx_str(val)}')
    return (' ' + ' '.join(out)) if out else ''


def jsx_str(v):
    if '"' not in v and '\n' not in v:
        return '"' + v + '"'
    return '{' + repr(v) + '}'


def text_jsx(t):
    parts = BIND.split(t)
    out = ''
    for i, p in enumerate(parts):
        if i % 2 == 0:
            if p:
                s = html.unescape(p)
                if s.strip() == '':
                    out += ' ' if ('\n' not in s and s) else ''
                    continue
                s = re.sub(r'\s+', ' ', s)
                out += '{' + repr(s) + '}' if re.search(r'[{}<>]', s) else s
        else:
            out += '{__n(__s(() => (' + p.strip() + ')))}'
    return out


out = []
stack = []
key_ctr = [0]

for m in TOKEN.finditer(tpl):
    if m.group(0).startswith('<!--'):
        continue
    closing, tag, raw, selfclose, text = m.group(1), m.group(2), m.group(3) or '', m.group(4), m.group(5)
    if text is not None:
        out.append(text_jsx(text))
        continue
    t = tag.lower() if not tag.startswith('sc-') else tag
    if closing:
        if t in VOID:
            continue  # void elements were already emitted self-closed
        if not stack:
            continue
        top = stack.pop()
        if top == 'sc-if':
            out.append('</>)}')
        elif top == 'sc-for':
            out.append('</React.Fragment>))}')
        elif top in VOID:
            pass
        else:
            out.append(f'</{top}>')
        continue
    attrs = {a.group(1): (a.group(3) if a.group(3) is not None else a.group(4) if a.group(4) is not None else a.group(5)) for a in ATTR.finditer(raw)}
    if t == 'sc-if':
        e = expr_of(attrs.get('value', 'false')) or 'false'
        out.append('{(' + e + ') && (<>')
        stack.append('sc-if')
        continue
    if t == 'sc-for':
        e = expr_of(attrs.get('list', '[]')) or '[]'
        as_ = attrs.get('as', 'item')
        out.append('{(' + e + ' || []).map((' + as_ + ', $index) => (<React.Fragment key={$index}>')
        stack.append('sc-for')
        continue
    tagname = tag if tag in ('svg',) else (tag if ':' not in tag else tag)
    if tag.lower() == 'viewbox':
        tagname = tag
    a = attrs_jsx(t, raw)
    if t in VOID or selfclose:
        out.append(f'<{tagname}{a} />')
        if t not in VOID and not selfclose:
            stack.append(t)
        continue
    out.append(f'<{tagname}{a}>')
    stack.append(tagname)

while stack:
    top = stack.pop()
    out.append('</>)}' if top == 'sc-if' else '</React.Fragment>))}' if top == 'sc-for' else f'</{top}>')

jsx = ''.join(out)
# React needs viewBox camelCase (html parser keeps original case already)
header = '''/* eslint-disable */
// AUTO-GENERATED from the Homebase design (Applestar). Do not edit by hand —
// change the design or src/design/HomebaseLogic.js, then regenerate.
import React from 'react'

// Bindings never throw: a broken one renders as empty, like the design tool.
const __s = (f) => { try { return f() } catch { return undefined } }

export function renderDesign(__v, __css, __attr, __n) {
  const { %s } = __v
  return (<>
''' % open(os.environ.get('DC_KEYS', '/tmp/dc/keys.txt')).read().strip().replace(',', ', ')
open(sys.argv[2], 'w').write(header + jsx + '\n  </>)\n}\n')
print('ok', len(jsx))
