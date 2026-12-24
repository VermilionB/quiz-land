import { AlignCenter, AlignLeft, AlignRight, Redo2, Undo2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Editor, {
  BtnBold,
  BtnBulletList,
  BtnNumberedList,
  BtnRedo,
  BtnStrikeThrough,
  BtnUnderline,
  BtnUndo,
  createButton,
  Toolbar,
} from 'react-simple-wysiwyg';

import styles from './TextEditor.module.css';

const BtnAlignLeft = createButton(
  'Align left',
  <AlignLeft aria-hidden size={16} />,
  'justifyLeft',
);
const BtnAlignCenter = createButton(
  'Align center',
  <AlignCenter aria-hidden size={16} />,
  'justifyCenter',
);
const BtnAlignRight = createButton(
  'Align right',
  <AlignRight aria-hidden size={16} />,
  'justifyRight',
);

interface IProps {
  id?: string;
  onChange: (value: string) => void;
  value: string;
  placeholder?: string;
}

export const TextEditor = ({ value, onChange, placeholder }: IProps) => {
  const { t } = useTranslation();

  return (
    <>
      <div className={styles.editor}>
        <Editor
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
        >
          <Toolbar className={styles.editorHeader}>
            <div className={styles.editorBtnWrap}>
              <Undo2 className={styles.editorBtnIcon} />
              <BtnUndo className={styles.editorBtn} />
            </div>
            <div className={styles.editorBtnWrap}>
              <Redo2 className={styles.editorBtnIcon} />
              <BtnRedo className={styles.editorBtn} />
            </div>
            <BtnBold className={styles.editorBtn} />
            <BtnAlignLeft
              className={styles.editorBtn}
              title={t('create_page.editor.align_left')}
              aria-label={t('create_page.editor.align_left')}
            />
            <BtnAlignCenter
              className={styles.editorBtn}
              title={t('create_page.editor.align_center')}
              aria-label={t('create_page.editor.align_center')}
            />
            <BtnAlignRight
              className={styles.editorBtn}
              title={t('create_page.editor.align_right')}
              aria-label={t('create_page.editor.align_right')}
            />
            <BtnUnderline className={styles.editorBtn} />
            <BtnStrikeThrough className={styles.editorBtn} />
            <BtnBulletList className={styles.editorBtn} />
            <BtnNumberedList className={styles.editorBtn} />
          </Toolbar>
        </Editor>
      </div>
    </>
  );
};
