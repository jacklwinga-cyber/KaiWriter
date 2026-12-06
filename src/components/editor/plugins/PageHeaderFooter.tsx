/** The header and footer drawn in one page's margins in Print Layout. */
import { fillHeaderFooterText, showsHeaderFooter, type PageSetup } from '../../../lib/pageSetup';
import styles from '../Editor.module.css';

export function PageHeaderFooter({ pageSetup, page, pages, title, margin }: {
  pageSetup: PageSetup; page: number; pages: number; title: string; margin: number;
}) {
  if (!showsHeaderFooter(pageSetup, page)) return null;
  const fill = (text?: string) => (text ? fillHeaderFooterText(text, { page, pages, title }) : '');
  const header = fill(pageSetup.headerText);
  const footer = fill(pageSetup.footerText);
  const number = pageSetup.pageNumbers === 'none' ? '' : `Page ${page} of ${pages}`;
  const numberInHeader = pageSetup.pageNumbers === 'header-right';
  const numberAlign = pageSetup.pageNumbers === 'footer-center' ? 'center' : 'flex-end';
  const style = { '--margin': `${margin}px` } as React.CSSProperties;
  return (
    <>
      {(header || (number && numberInHeader)) && (
        <div className={styles.pageHeader} style={style}>
          <span>{header}</span>
          <span>{numberInHeader ? number : ''}</span>
        </div>
      )}
      {(footer || (number && !numberInHeader)) && (
        <div className={styles.pageFooter} style={{ ...style, justifyContent: footer ? 'space-between' : numberAlign }}>
          {footer && <span>{footer}</span>}
          <span>{numberInHeader ? '' : number}</span>
        </div>
      )}
    </>
  );
}
