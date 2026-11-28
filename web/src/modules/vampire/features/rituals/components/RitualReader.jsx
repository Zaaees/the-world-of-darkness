import CatalogText from '../../../../../core/content/CatalogText';
// site-content: migrated
import { siteText, displayText, useSiteContent } from '../../../../../core/content/store';
import SiteText from '../../../../../core/content/SiteText';
import React, { useId } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import { ArrowLeft, BookOpen, X } from 'lucide-react';
import { getDisciplineName } from '../../../../../utils/translations';
import Sigil from '../../../components/Sigil';

/**
 * Recursively extracts text content from React children.
 * Handles strings, numbers, arrays, and React elements.
 */
const extractTextContent = (children) => {
    if (typeof children === 'string') return children;
    if (typeof children === 'number') return String(children);
    if (children == null) return '';
    if (Array.isArray(children)) {
        return children.map(extractTextContent).join('');
    }
    if (React.isValidElement(children) && children.props?.children) {
        return extractTextContent(children.props.children);
    }
    return '';
};

// Rendu du markdown des rituels. Les classes historiques (font-serif, text-red-600, font-body) restent sur les
// éléments ; la palette du socle les recouvre dans vampire-theme.css (.reader__md).
const components = {
    h1: ({ node: _node, ...props }) => <h1 className="font-serif text-red-600" {...props} />,
    h2: ({ node: _node, ...props }) => <h2 className="font-serif" {...props} />,
    h3: ({ node: _node, ...props }) => <h3 className="font-serif" {...props} />,
    h4: ({ node: _node, ...props }) => <h4 className="font-serif" {...props} />,

    // Paragraphes : lettrine sur le premier (CSS) ; les paragraphes « Système: » sont encadrés.
    p: ({ node: _node, children, ...props }) => {
        const textContent = extractTextContent(children);
        const isSystem = textContent.startsWith('System:') ||
            textContent.startsWith('Système:') ||
            textContent.startsWith('**System:**') ||
            textContent.startsWith('**Système:**');

        if (isSystem) {
            return (
                <div className="reader__system">
                    <p {...props}>{children}</p>
                </div>
            );
        }
        return <p className="font-body" {...props}>{children}</p>;
    },

    strong: ({ node: _node, ...props }) => <strong {...props} />,
    b: ({ node: _node, ...props }) => <strong {...props} />,
    blockquote: ({ node: _node, ...props }) => <blockquote {...props} />,
    ul: ({ node: _node, ...props }) => <ul {...props} />,
    ol: ({ node: _node, ...props }) => <ol {...props} />,
};

// Lecteur de rituel (disciplines v7, scène 4) : texte entier, sans cadre à hauteur fixe ; lettrine or de 3 lignes,
// Durée / Coût en filets, ingrédients sur filet or, étapes numérotées. Sur mobile, « Tous les rituels » ramène à l'index.
const RitualReader = ({ ritual, onClose }) => {
    useSiteContent();
    const titleId = useId();
    if (!ritual) {
        return (
            <div className="reader reader--empty">
                <BookOpen className="ic" aria-hidden="true" />
                <p><SiteText contentKey="vampire.text.01498" /></p>
            </div>
        );
    }

    return (
        <article className="reader" aria-labelledby={titleId}>
            <header className="reader__head">
                {onClose && (
                    <button type="button" className="reader__back" onClick={onClose}>
                        <ArrowLeft className="ic" aria-hidden="true" /><span><SiteText contentKey="vampire.text.03105" /></span>
                    </button>
                )}
                <div className="reader__titlebox">
                    <Sigil discipline={ritual.discipline} size="lg" />
                    <div>
                        <p className="caps">
                            <span><SiteText contentKey="vampire.text.01499" /><CatalogText scope={"vampire"} value={ritual.level} /></span>
                            {ritual.discipline && <>{' · '}<span><CatalogText scope={"vampire"} value={getDisciplineName(ritual.discipline)} /></span></>}
                        </p>
                        <h2 className="reader__title" id={titleId} tabIndex={-1}><CatalogText scope={"vampire"} value={ritual.name} /></h2>
                    </div>
                </div>
                {onClose && (
                    <button type="button" className="dialog__x reader__x" onClick={onClose} aria-label={siteText("vampire.text.01500")}>
                        <X className="ic" aria-hidden="true" />
                    </button>
                )}
            </header>

            <div className="reader__body break-words [overflow-wrap:anywhere]">
                <div className="reader__md">
                    <ReactMarkdown components={components} rehypePlugins={[rehypeSanitize]} skipHtml>
                        {displayText("vampire", ritual.description_md || ritual.description || siteText("vampire.text.01501"))}
                    </ReactMarkdown>
                </div>

                <dl className="rmeta">
                    {ritual.duration && (
                        <div><dt><SiteText contentKey="vampire.text.01502" /></dt><dd><CatalogText scope={"vampire"} value={ritual.duration} /></dd></div>
                    )}
                    <div><dt><SiteText contentKey="vampire.text.01503" /></dt><dd><SiteText contentKey="vampire.text.01504" /></dd></div>
                </dl>

                {ritual.ingredients && (
                    <section className="ingr">
                        <h3 className="caps"><SiteText contentKey="vampire.text.01505" /></h3>
                        <p><CatalogText scope={"vampire"} value={ritual.ingredients} /></p>
                    </section>
                )}

                {ritual.steps && ritual.steps.length > 0 && (
                    <section className="rite">
                        <h3 className="rite__t"><SiteText contentKey="vampire.text.01506" /></h3>
                        <ol>
                            {ritual.steps.map((step, idx) => (
                                <li key={idx}>
                                    {displayText("vampire", step).replace(/^\d+\.\s*/, '') /* Remove numbering after resolving the editorial text */}
                                </li>
                            ))}
                        </ol>
                    </section>
                )}
            </div>
        </article>
    );
};

export default RitualReader;
