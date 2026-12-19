import { useEffect, useId, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import BottomSheet from 'react-light-sheet';
import { useTranslation } from 'react-i18next';

import { Background } from '@/shared/components/Background';
import { useAppStore } from '@/shared/stores/appStore';

import styles from './Drawer.module.css';

const portalContainer = document.getElementById('modals')!;

type DrawerProps = {
  withNavigation?: boolean;
  isOpen: boolean;
  onClose: () => void;
  title?: ReactNode;
  headerActions?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
};

export const Drawer = ({
  withNavigation = true,
  isOpen,
  onClose,
  title,
  headerActions,
  children,
  actions,
}: DrawerProps) => {
  const titleId = useId();
  const { t } = useTranslation();
  const setNavigationVisible = useAppStore((store) => store.setNavigationVisible);

  useEffect(() => {
    if (withNavigation) {
      setNavigationVisible(!isOpen);
    }
  }, [isOpen, withNavigation, setNavigationVisible]);

  return createPortal(
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      closeLabel={t('filter.close')}
      ariaLabel={t('filter.drawerLabel')}
      ariaLabelledBy={title ? titleId : undefined}
      overlayClassName={styles.overlay}
      sheetClassName={styles.container}
      headerClassName={styles.header}
      header={
        (title || headerActions) && (
          <div className={styles.filterHeader}>
            {title && <span id={titleId} className={styles.filterTitle}>{title}</span>}
            {headerActions && <div className={styles.filterAction}>{headerActions}</div>}
          </div>
        )
      }
    >
      <Background absolute />
      <div className={styles.content}>{children}</div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </BottomSheet>,
    portalContainer,
  );
};
