/** The header and footer drawn in one page's margins in Print Layout. */
import { headerFooterForPage, type PageBox, type PageSetup, type PagePlace } from '../../../lib/pageSetup';
import styles from '../Editor.module.css';

type Filled = NonNullable<ReturnType<typeof headerFooterForPage>['header']>;

function Line({ parts, className, style }: { parts: Filled; className: string; style: React.CSSProperties }) {
  return (
    <div className={className} style={style}>
      {parts.image && (
        <img
          src={parts.image.src}
          alt=""
          style={{ height: parts.image.height, maxWidth: '100%', objectFit: 'contain', alignSelf: parts.image.align === 'center' ? 'center' : parts.image.align === 'right' ? 'flex-end' : 'flex-start' }}
        />
      )}
      {(parts.left || parts.center || parts.right) && (
        <div className={styles.pageHeaderParts}>
          <span>{parts.left}</span>
          <span style={{ textAlign: 'center' }}>{parts.center}</span>
          <span style={{ textAlign: 'right' }}>{parts.right}</span>
        </div>
      )}
    </div>
  );
}

export function PageHeaderFooter({ pageSetup, page, pages, title, box, place }: {
  pageSetup: PageSetup; page: number; pages: number; title: string; box: PageBox; place?: PagePlace;
}) {
  const { header, footer } = headerFooterForPage(pageSetup, page, pages, title, place);
  const sides = { left: box.left, right: box.right };
  return (
    <>
      {header && <Line parts={header} className={styles.pageHeader} style={{ ...sides, top: box.headerDistance, maxHeight: Math.max(0, box.top - box.headerDistance) }} />}
      {footer && <Line parts={footer} className={styles.pageFooter} style={{ ...sides, bottom: box.footerDistance, maxHeight: Math.max(0, box.bottom - box.footerDistance) }} />}
    </>
  );
}
