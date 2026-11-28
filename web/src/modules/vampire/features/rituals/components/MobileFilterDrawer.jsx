// site-content: migrated
import { siteText, useSiteContent } from '../../../../../core/content/store';
import SiteText from '../../../../../core/content/SiteText';
import React from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import FilterContent from './FilterContent';

/**
 * MobileFilterDrawer - Slide-up drawer for mobile filter access.
 * Uses the World of Darkness aesthetic with smooth animations.
 * Respects prefers-reduced-motion for accessibility.
 * 
 * @param {Object} props
 * @param {boolean} props.isOpen - Whether the drawer is visible
 * @param {Function} props.onClose - Callback to close the drawer
 */
export default function MobileFilterDrawer({ isOpen, onClose }) {
    useSiteContent();
    const prefersReducedMotion = useReducedMotion();

    // Animation configuration
    const backdropVariants = {
        hidden: { opacity: 0 },
        visible: { opacity: 1 },
    };

    const drawerVariants = prefersReducedMotion
        ? {
            hidden: { opacity: 0 },
            visible: { opacity: 1 },
        }
        : {
            hidden: { y: '100%', opacity: 0.8 },
            visible: { y: 0, opacity: 1 },
        };

    const handleBackdropClick = (e) => {
        if (e.target === e.currentTarget) {
            onClose();
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Escape') {
            onClose();
        }
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    className="drawer-layer"
                    initial="hidden"
                    animate="visible"
                    exit="hidden"
                    onKeyDown={handleKeyDown}
                    tabIndex={-1}
                >
                    {/* Backdrop (fond du socle ; la classe bg-black/60 sert de repère aux tests) */}
                    <motion.div
                        className="drawer__backdrop bg-black/60"
                        variants={backdropVariants}
                        transition={{ duration: prefersReducedMotion ? 0.1 : 0.2 }}
                        onClick={handleBackdropClick}
                    />

                    {/* Tiroir (disciplines v7, planche d'états) : surface angulaire, titre Cormorant, fermeture 44 × 44 */}
                    <motion.div
                        className="drawer"
                        variants={drawerVariants}
                        transition={{
                            duration: prefersReducedMotion ? 0.1 : 0.2,
                            ease: 'easeOut',
                        }}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="filter-drawer-title"
                    >
                        <header className="drawer__h">
                            <h2 id="filter-drawer-title" className="drawer__t"><SiteText contentKey="vampire.text.01487" /></h2>
                            <button
                                type="button"
                                onClick={onClose}
                                className="dialog__x min-w-[44px] min-h-[44px]"
                                aria-label={siteText("vampire.text.01488")}
                            >
                                <X className="ic" aria-hidden="true" />
                            </button>
                        </header>

                        <div className="drawer__body">
                            <FilterContent onFilterChange={onClose} showSearch={false} />
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
