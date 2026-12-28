/**
 * Layout ▸ Arrange, as in Word: position, text wrapping, layering, the
 * selection pane, alignment and rotation of the selected picture or shape.
 */
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $createNodeSelection, $getNodeByKey, $getRoot, $setSelection, type NodeKey } from 'lexical';
import { AlignCenterHorizontal, BringToFront, Group, Layers, PanelsTopLeft, RotateCw, SendToBack, WrapText } from 'lucide-react';
import { useEffect, useState } from 'react';
import { $isImageNode, type ImageNode } from '../nodes/ImageNode';
import { rotate, WRAP_LABELS, type ImageHAlign, type ImageLayout, type ImageWrap } from '../nodes/imageLayout';
import { pictureSize, usePictureSelection } from '../picture/pictureSelection';
import { Dropdown } from './RibbonDropdown';
import { smooth } from '../../../lib/ui/motion';

const item: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', padding: '6px 8px', border: 'none', borderRadius: 4, background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 13 };
const picked = (on: boolean): React.CSSProperties => ({ ...item, background: on ? 'var(--bg-hover)' : 'transparent', fontWeight: on ? 600 : 400 });
const hint: React.CSSProperties = { display: 'block', fontSize: 11, color: 'var(--text-secondary)' };
const icon = { size: 24, 'aria-hidden': true } as const;

/** Word's position presets that KaiWriter can show. */
const POSITIONS: Array<{ name: string; hint: string; layout: Partial<ImageLayout> }> = [
  { name: 'In Line with Text', hint: 'The picture sits in the line, like a large letter', layout: { wrap: 'inline', align: 'left' } },
  { name: 'Left, text wrapping', hint: 'At the left margin, text flows down its right side', layout: { wrap: 'square', align: 'left' } },
  { name: 'Centre, text above and below', hint: 'In the middle of the line, text above and below', layout: { wrap: 'topBottom', align: 'center' } },
  { name: 'Right, text wrapping', hint: 'At the right margin, text flows down its left side', layout: { wrap: 'square', align: 'right' } },
];

interface Info { layout: ImageLayout }
interface Listed { key: NodeKey; name: string }

export function ArrangeGroup({ disabled: tabDisabled = false }: { disabled?: boolean }) {
  const [editor] = useLexicalComposerContext();
  const [now, remembered] = usePictureSelection(editor);
  const key = now ?? null;
  const [info, setInfo] = useState<Info | null>(null);
  useEffect(() => {
    const read = () => {
      const next = key ? editor.read(() => { const n = $getNodeByKey(key); return $isImageNode(n) ? { layout: n.getLayout() } : null; }) : null;
      setInfo((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    read();
    return editor.registerUpdateListener(() => { read(); });
  }, [editor, key]);
  const target = key ?? remembered;
  const off = tabDisabled || !key || !info;
  const update = (fn: (n: ImageNode) => void) => {
    if (!target) return;
    editor.update(() => {
      const n = $getNodeByKey(target);
      if (!$isImageNode(n)) return;
      fn(n);
      // Keep the picture selected, so the next Arrange button works on it too.
      const selection = $createNodeSelection(); selection.add(target); $setSelection(selection);
    });
  };
  const setLayout = (layout: Partial<ImageLayout>) => update((n) => n.setLayout(layout));
  const turn = (by: 90 | -90) => {
    if (!target) return;
    const size = pictureSize(editor, target);
    update((n) => {
      const d = n.getDimensions();
      if (size && (typeof d.width !== 'number' || typeof d.height !== 'number' || !d.width || !d.height)) n.setDimensions(size.width, size.height);
      n.setRotation(rotate(n.getRotation(), by));
    });
  };
  const align = (to: ImageHAlign) => {
    const wrap = info?.layout.wrap;
    // A picture in the line of text moves onto its own line to be aligned; a wrapped one keeps its wrapping.
    if (wrap === 'square') setLayout({ align: to === 'center' ? 'left' : to, ...(to === 'center' ? { wrap: 'topBottom', align: 'center' } : {}) });
    else if (wrap === 'behind' || wrap === 'front') setLayout({ align: to });
    else setLayout({ wrap: 'topBottom', align: to });
  };
  const listPictures = (): Listed[] => editor.read(() => {
    const out: Listed[] = [];
    let picture = 0;
    const walk = (node: ReturnType<typeof $getRoot>) => {
      for (const child of node.getChildren()) {
        if ($isImageNode(child)) {
          const kind = child.getDrawing()?.kind;
          picture += 1;
          const base = kind === 'chart' ? 'Chart' : kind ? 'Shape' : 'Picture';
          out.push({ key: child.getKey(), name: child.getAltText().trim() ? `${base} ${picture}: ${child.getAltText().trim().slice(0, 40)}` : `${base} ${picture}` });
        } else if ('getChildren' in child) walk(child as unknown as ReturnType<typeof $getRoot>);
      }
    };
    walk($getRoot());
    return out;
  });
  const choose = (k: NodeKey) => {
    editor.update(() => { const selection = $createNodeSelection(); selection.add(k); $setSelection(selection); });
    editor.getElementByKey(k)?.scrollIntoView({ block: 'center', behavior: smooth() });
  };
  const wrap = info?.layout.wrap;
  const why = tabDisabled ? undefined : 'Select a picture, shape or chart first';

  return (
    <>
      <Dropdown label="Position" icon={<PanelsTopLeft {...icon} />} disabled={off} title={off ? why : 'Where the picture sits on the page'}>{(close) => <div role="menu" aria-label="Position">
        {POSITIONS.map((p) => {
          const on = wrap === p.layout.wrap && (p.layout.wrap === 'inline' || info?.layout.align === p.layout.align);
          return <button key={p.name} type="button" role="menuitemradio" aria-checked={on} style={picked(on)} onClick={() => { setLayout(p.layout); close(); }}><span><strong>{p.name}</strong><span style={hint}>{p.hint}</span></span></button>;
        })}
      </div>}</Dropdown>
      <Dropdown label="Wrap Text" caption={<>Wrap<br />Text</>} icon={<WrapText {...icon} />} disabled={off} title={off ? why : 'How text flows around the picture'}>{(close) => <div role="menu" aria-label="Wrap Text">
        {(Object.keys(WRAP_LABELS) as ImageWrap[]).map((w) => <button key={w} type="button" role="menuitemradio" aria-checked={wrap === w} style={picked(wrap === w)} onClick={() => { setLayout({ wrap: w }); close(); }}>{WRAP_LABELS[w]}</button>)}
      </div>}</Dropdown>
      <Dropdown label="Bring Forward" caption={<>Bring<br />Forward</>} icon={<BringToFront {...icon} />} disabled={off} title={off ? why : 'Put the picture in front of the text'}>{(close) => <div role="menu" aria-label="Bring Forward">
        <button type="button" role="menuitemradio" aria-checked={wrap === 'front'} style={picked(wrap === 'front')} onClick={() => { setLayout({ wrap: 'front' }); close(); }}><span><strong>Bring in Front of Text</strong><span style={hint}>The picture covers the text; drag it anywhere</span></span></button>
      </div>}</Dropdown>
      <Dropdown label="Send Backward" caption={<>Send<br />Backward</>} icon={<SendToBack {...icon} />} disabled={off} title={off ? why : 'Put the picture behind the text'}>{(close) => <div role="menu" aria-label="Send Backward">
        <button type="button" role="menuitemradio" aria-checked={wrap === 'behind'} style={picked(wrap === 'behind')} onClick={() => { setLayout({ wrap: 'behind' }); close(); }}><span><strong>Send Behind Text</strong><span style={hint}>The text runs over the picture, as a background</span></span></button>
      </div>}</Dropdown>
      <Dropdown label="Selection Pane" caption={<>Selection<br />Pane</>} icon={<Layers {...icon} />} disabled={tabDisabled} title="The pictures, shapes and charts in this document">{(close) => {
        const listed = listPictures();
        return <div role="menu" aria-label="Selection Pane" style={{ minWidth: 240 }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', padding: '4px 8px' }}>Objects in this document</div>
          {listed.length ? listed.map((p) => <button key={p.key} type="button" role="menuitemradio" aria-checked={p.key === key} style={picked(p.key === key)} onClick={() => { choose(p.key); close(); }}>{p.name}</button>)
            : <div style={{ ...hint, padding: '6px 8px' }}>No pictures, shapes or charts yet.</div>}
        </div>;
      }}</Dropdown>
      <Dropdown label="Align" icon={<AlignCenterHorizontal {...icon} />} disabled={off} title={off ? why : 'Line the picture up with the margins'}>{(close) => <div role="menu" aria-label="Align">
        {([['left', 'Align Left'], ['center', 'Align Centre'], ['right', 'Align Right']] as const).map(([to, name]) => {
          const on = wrap !== 'inline' && info?.layout.align === to;
          return <button key={to} type="button" role="menuitemradio" aria-checked={on} style={picked(on)} onClick={() => { align(to); close(); }}>{name}</button>;
        })}
      </div>}</Dropdown>
      <Dropdown label="Group" icon={<Group {...icon} />} disabled title="Group: combining several shapes into one is not available yet">{() => null}</Dropdown>
      <Dropdown label="Rotate" icon={<RotateCw {...icon} />} disabled={off} title={off ? why : 'Turn or flip the picture'}>{(close) => <div role="menu" aria-label="Rotate">
        <button type="button" role="menuitem" style={item} onClick={() => { turn(90); close(); }}>Rotate Right 90°</button>
        <button type="button" role="menuitem" style={item} onClick={() => { turn(-90); close(); }}>Rotate Left 90°</button>
        <button type="button" role="menuitem" style={item} onClick={() => { update((n) => n.setFlip(n.getFlip().flipH, !n.getFlip().flipV)); close(); }}>Flip Vertical</button>
        <button type="button" role="menuitem" style={item} onClick={() => { update((n) => n.setFlip(!n.getFlip().flipH, n.getFlip().flipV)); close(); }}>Flip Horizontal</button>
      </div>}</Dropdown>
    </>
  );
}
