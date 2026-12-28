import {searchDocument,type SearchPart,type SearchResult} from '../../../lib/navigation';
/**
 * NavigationSidebarPlugin.tsx — P2-A document outline / navigation
 *
 * Changes from original:
 *  1. Initial load: reads headings from current editorState on mount
 *     (not only on subsequent edits via registerUpdateListener)
 *  2. No `any` — uses $isElementNode + typed LexicalNode traversal
 *  3. All h1–h6 indent levels via headingIndentDepth()
 *  4. Two distinct empty states:
 *       • document has no headings → instructional prompt
 *       • has headings but none match search → "No headings match …"
 *  5. Scroll-based active section highlighting via .headingItemActive
 */

import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useCallback, useEffect, useState } from 'react';
import { $getRoot, $isElementNode, $createRangeSelection, $setSelection, type LexicalNode } from 'lexical';
import { $isHeadingNode } from '@lexical/rich-text';
import { Search, X } from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';
import { type OutlineEntry, headingIndentDepth } from '../../../lib/outlineStore';
import { smooth } from '../../../lib/ui/motion';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Extract outline entries from inside a live Lexical editorState.read() call.
 * Must be called within an active read context.
 */
function extractOutlineLive(): OutlineEntry[] {
  const root = $getRoot();
  const entries: OutlineEntry[] = [];

  function traverse(node: LexicalNode): void {
    if ($isHeadingNode(node)) {
      const tag = node.getTag();          // 'h1' | 'h2' | … | 'h6'
      const level = parseInt(tag.slice(1), 10);
      entries.push({
        key: node.getKey(),
        text: node.getTextContent(),
        tag: tag as OutlineEntry['tag'],
        level,
      });
      return;  // headings cannot contain nested headings
    }
    if ($isElementNode(node)) {
      node.getChildren().forEach(traverse);
    }
  }

  root.getChildren().forEach(traverse);
  return entries;
}

/** Walk up the DOM to find the nearest scrollable ancestor. */
function getScrollParent(el: Element): Element {
  let node: Element | null = el.parentElement;
  while (node && node !== document.documentElement) {
    const { overflow, overflowY } = getComputedStyle(node);
    if (/auto|scroll/.test(overflow + overflowY)) return node;
    node = node.parentElement;
  }
  return document.documentElement;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function NavigationSidebarPlugin({ onClose }: { onClose?: () => void }) {
  const [editor] = useLexicalComposerContext();
  const [outline, setOutline] = useState<OutlineEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [navTab, setNavTab] = useState<'Headings' | 'Pages' | 'Results'>('Headings');
  const [activeKey, setActiveKey] = useState<string | null>(null);

  const [parts,setParts]=useState<SearchPart[]>([]);
  const [pages,setPages]=useState<{number:number;preview:string}[]>([{number:1,preview:''}]);
  const [selectedResult,setSelectedResult]=useState(-1);
  useEffect(()=>{
    let frame=0;
    const measure=()=>{if(navTab!=='Pages')return;cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{
      editor.getEditorState().read(()=>{
        const root=editor.getRootElement();if(!root)return;
        const rect=root.getBoundingClientRect();const scale=rect.width/(root.offsetWidth||rect.width||1);
        const css=getComputedStyle(root);const stride=Number(root.dataset.kwPageStride)||0;const height=stride||Math.max(100,(parseFloat(css.getPropertyValue('--page-min-height'))||1122)-2*(parseFloat(css.getPropertyValue('--page-padding'))||96));
        const blocks=$getRoot().getChildren();let breaks=0;const snippets=new Map<number,string>();let count=1;
        for(const block of blocks){const el=editor.getElementByKey(block.getKey());if(!el)continue;if(block.getType()==='pagebreak'){if(!stride)breaks++;continue;}
          const box=el.getBoundingClientRect();const first=Math.max(1,Math.floor((box.top-rect.top)/(scale||1)/height)+1+breaks);const last=Math.max(first,Math.ceil((box.bottom-rect.top)/(scale||1)/height)+breaks);count=Math.max(count,last);
          const text=block.getTextContent();for(let page=first;page<=Math.min(last,2000);page++){const chunk=text.slice(Math.floor((page-first)*text.length/(last-first+1)),Math.floor((page-first+1)*text.length/(last-first+1)));snippets.set(page,((snippets.get(page)||'')+' '+chunk).trim().slice(0,140));}
        }
        setPages(Array.from({length:Math.min(2000,Math.max(count,Number(root.dataset.kwPages)||0)+(!stride&&$getRoot().getLastChild()?.getType()==='pagebreak'?1:0))},(_,i)=>({number:i+1,preview:snippets.get(i+1)||'Blank page / page break'})));
      });
    });};
    const collect=()=>{if(navTab==='Results')editor.getEditorState().read(()=>setParts($getRoot().getAllTextNodes().map(n=>({key:n.getKey(),text:n.getTextContent(),parent:n.getParent()?.getKey()||''}))));measure();};collect();
    const unregister=editor.registerUpdateListener(({dirtyElements,dirtyLeaves})=>{if(dirtyElements.size||dirtyLeaves.size)collect();});const root=editor.getRootElement();const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(measure):null;if(root)observer?.observe(root);window.addEventListener('resize',measure);
    return()=>{unregister();observer?.disconnect();window.removeEventListener('resize',measure);cancelAnimationFrame(frame);};
  },[editor,navTab]);
  const results=searchDocument(parts,searchQuery);
  const openResult=(result:SearchResult,index:number)=>{editor.update(()=>{const selection=$createRangeSelection();selection.anchor.set(result.key,result.start,'text');selection.focus.set(result.endKey,result.end,'text');$setSelection(selection);},{discrete:true});editor.focus();editor.getElementByKey(result.key)?.scrollIntoView({behavior: smooth(),block:'center'});setSelectedResult(index);};
  const openPage=(number:number)=>{const root=editor.getRootElement();if(!root)return;const css=getComputedStyle(root);const stride=Number(root.dataset.kwPageStride)||0;const height=stride||Math.max(100,(parseFloat(css.getPropertyValue('--page-min-height'))||1122)-2*(parseFloat(css.getPropertyValue('--page-padding'))||96));const scale=root.getBoundingClientRect().width/(root.offsetWidth||1);const scroll=getScrollParent(root);const top=scroll.getBoundingClientRect().top;scroll.scrollTo({top:scroll.scrollTop+root.getBoundingClientRect().top-top+(number-1)*height*scale,behavior: smooth()});};

  // ── 1. Initial load + live updates ──────────────────────────────────────

  useEffect(() => {
    // Read current state immediately so headings appear on mount
    editor.getEditorState().read(() => {
      setOutline(extractOutlineLive());
    });

    // Keep in sync with every subsequent change
    return editor.registerUpdateListener(({ editorState,dirtyElements,dirtyLeaves }) => {
      if(!dirtyElements.size&&!dirtyLeaves.size)return;
      editorState.read(() => {
        setOutline(extractOutlineLive());
      });
    });
  }, [editor]);

  // ── 2. Scroll-based active-section tracking ──────────────────────────────

  useEffect(() => {
    const editorEl = editor.getRootElement();
    if (!editorEl) return;

    const scrollContainer = getScrollParent(editorEl);

    const updateActive = () => {
      const containerTop =
        scrollContainer === document.documentElement
          ? 0
          : scrollContainer.getBoundingClientRect().top;

      // The heading whose top edge most recently crossed the 80px threshold
      const threshold = containerTop + 80;
      let nextActive: string | null = null;

      for (const entry of outline) {
        const el = editor.getElementByKey(entry.key);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= threshold) {
          nextActive = entry.key;
        }
      }

      setActiveKey(nextActive);
    };

    scrollContainer.addEventListener('scroll', updateActive, { passive: true });
    updateActive(); // set initial active on mount

    return () => scrollContainer.removeEventListener('scroll', updateActive);
  }, [editor, outline]);

  // ── 3. Navigate on click ─────────────────────────────────────────────────

  const scrollToHeading = useCallback(
    (key: string) => {
      const el = editor.getElementByKey(key);
      if (el) {
        el.scrollIntoView({ behavior: smooth(), block: 'start' });
        setActiveKey(key);
      }
    },
    [editor],
  );

  // ── 4. Filtered view ─────────────────────────────────────────────────────

  const trimmedQuery = searchQuery.trim();
  const filteredOutline = trimmedQuery
    ? outline.filter(h => h.text.toLowerCase().includes(trimmedQuery.toLowerCase()))
    : outline;

  // ── 5. Render helpers ────────────────────────────────────────────────────

  const renderHeadingsTab = () => {
    // Case A: document has no headings at all → instructional prompt
    if (outline.length === 0) {
      return (
        <div className={styles.outlineEmpty}>
          <div className={styles.outlineEmptyIcon}>=</div>
          <div>Add headings (H1, H2, H3) to navigate your document.</div>
        </div>
      );
    }

    // Case B: has headings, but none match the current search filter
    if (filteredOutline.length === 0) {
      return (
        <div className={styles.outlineEmpty}>
          No headings match &ldquo;{searchQuery}&rdquo;
        </div>
      );
    }

    // Case C: render the matching entries
    return (
      <>
        {filteredOutline.map(entry => {
          const indent   = headingIndentDepth(entry.level);
          const isActive = entry.key === activeKey;
          const isH1     = entry.level === 1;

          return (
            <div
              key={entry.key}
              role="button"
              tabIndex={0}
              onClick={() => scrollToHeading(entry.key)}
              onKeyDown={e => e.key === 'Enter' && scrollToHeading(entry.key)}
              className={`${styles.headingItem} ${isActive ? styles.headingItemActive : ''}`}
              style={{
                paddingLeft: `${16 + indent * 12}px`,
                cursor: 'pointer',
                color: isH1 ? 'var(--brand-primary)' : 'inherit',
                fontWeight: isH1 ? 600 : 400,
              }}
              title={entry.text || `Empty H${entry.level} heading`}
            >
              {isH1 && <span style={{ marginRight: '8px', fontSize: '10px' }}>v</span>}
              <span style={{ fontSize: isH1 ? '12px' : '11px' }}>
                {entry.text || <em style={{ opacity: 0.5 }}>Empty heading</em>}
              </span>
            </div>
          );
        })}
      </>
    );
  };

  // ── 6. Full render ───────────────────────────────────────────────────────

  return (
    <div className={styles.navigationPane}>
      <div className={styles.paneHeader}>
        <span>Navigation</span>
        <X
          size={16}
          color="var(--text-secondary)"
          style={{ cursor: 'pointer' }}
          onClick={onClose}
        />
      </div>

      <div className={styles.paneContent}>
        <div className={styles.searchBox}>
          <Search size={14} color="var(--text-secondary)" />
          <input
            type="text"
            aria-label="Search document"
            placeholder="Search document text…"
            className={styles.searchInput}
            value={searchQuery}
            onChange={e => {setSearchQuery(e.target.value);setSelectedResult(-1);if(e.target.value)setNavTab('Results');}}
          />
        </div>

        <div className={styles.navTabs} role="tablist" aria-label="Document navigation">
          {(['Headings', 'Pages', 'Results'] as const).map(tab => (
            <button type="button" role="tab" aria-selected={navTab===tab}
              key={tab}
              className={`${styles.navTab} ${navTab === tab ? styles.navTabActive : ''}`}
              onClick={() => setNavTab(tab)}
            >
              {tab}
            </button>
          ))}
        </div>

        {navTab === 'Headings' && renderHeadingsTab()}

        {navTab === 'Pages' && (
          <div className={styles.outlineEmpty}>
            <p>Approximate screen pages · print/export pagination may differ.</p>{pages.map(page=><button key={page.number} onClick={()=>openPage(page.number)} style={{display:'block',width:'100%',textAlign:'left',margin:'8px 0',padding:12,border:'1px solid var(--border-color)',borderRadius:6,background:'var(--bg-surface)',color:'var(--text-primary)'}}><strong>Page {page.number}</strong><span style={{display:'block',marginTop:8,fontSize:12,lineHeight:1.5}}>{page.preview}</span></button>)}
          </div>
        )}

        {navTab === 'Results' && (
          <div className={styles.outlineEmpty}>
            {!searchQuery.trim()?<p>Type in the search box to find text throughout your document.</p>:<><p>{results.length}{results.length===500?'+':''} results</p>{results.length>0&&<div><button disabled={selectedResult<=0} onClick={()=>openResult(results[selectedResult-1],selectedResult-1)}>Previous result</button><button disabled={selectedResult>=results.length-1} onClick={()=>openResult(results[selectedResult+1],selectedResult+1)}>Next result</button></div>}{results.map((result,index)=><button key={index} onClick={()=>openResult(result,index)} aria-pressed={selectedResult===index} style={{display:'block',width:'100%',textAlign:'left',padding:10,margin:'8px 0',background:selectedResult===index?'var(--accent-light)':'var(--bg-surface)',color:'var(--text-primary)',border:'1px solid var(--border-color)',borderRadius:6}}>{index+1}. {result.preview}</button>)}{!results.length&&<p>No matches. Try a different word or phrase.</p>}</>}
          </div>
        )}
      </div>
    </div>
  );
}
