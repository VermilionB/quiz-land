import clsx from 'clsx';
import { type PropsWithChildren, useEffect, useState } from 'react';

import { dismissKeyboard } from '@/shared/utils/dismissKeyboard';

import styles from './Popup.module.css';

const TRANSITION = 300;

interface IProps {
  isOpen: boolean;
  onClose: () => void;
}

export const Popup = ({ isOpen, children, onClose }: PropsWithChildren<IProps>) => {
  const [isShow, setIsShow] = useState<boolean>(false);
  const [viewport, setViewport] = useState<{ height?: number; top?: number }>({});

  useEffect(() => {
    let hideTimer: number | undefined;
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIsShow(true);
    } else {
      document.body.style.overflow = '';
      dismissKeyboard();
      hideTimer = window.setTimeout(() => setIsShow(false), TRANSITION);
    }

    return () => {
      if (hideTimer) window.clearTimeout(hideTimer);
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isShow || typeof window === 'undefined') return;
    const visualViewport = window.visualViewport;
    const updateViewport = () => {
      setViewport({
        height: visualViewport?.height ?? window.innerHeight,
        top: visualViewport?.offsetTop ?? 0,
      });
    };
    updateViewport();
    visualViewport?.addEventListener('resize', updateViewport);
    visualViewport?.addEventListener('scroll', updateViewport);
    window.addEventListener('resize', updateViewport);
    return () => {
      visualViewport?.removeEventListener('resize', updateViewport);
      visualViewport?.removeEventListener('scroll', updateViewport);
      window.removeEventListener('resize', updateViewport);
    };
  }, [isShow]);

  const handleClose = () => {
    dismissKeyboard();
    onClose();
  };

  if (!isShow) return null;

  return (
    <div
      className={clsx(styles.popup, isOpen ? styles.popupOpen : styles.popupClose)}
      style={
        viewport.height
          ? {
              height: `${viewport.height}px`,
              top: `${viewport.top ?? 0}px`,
              bottom: 'auto',
            }
          : undefined
      }
    >
      <div
        className={styles.popupOverlay}
        onClick={handleClose}
      />
      <div
        className={styles.popupWrap}
        onFocusCapture={(event) => {
          const target = event.target as HTMLElement | null;
          if (!target?.scrollIntoView) return;
          window.setTimeout(() => {
            target.scrollIntoView({ block: 'center', behavior: 'smooth' });
          }, 60);
        }}
      >
        <div
          className={styles.popupContent}
          data-popup-content
        >
          {children}
        </div>
      </div>
    </div>
  );
};
