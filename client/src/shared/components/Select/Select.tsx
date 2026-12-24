import clsx from 'clsx';
import { ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { useClickOutside } from '@/shared/hooks/useClickOutside';

import styles from './Select.module.css';

export interface ISelectOption {
  value: string;
  label: string;
}

interface IProps {
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
  options: ISelectOption[];
  disabled?: boolean;
  id?: string;
  name?: string;
  ariaLabel?: string;
  className?: string;
  menuClassName?: string;
  size?: 'default' | 'compact';
  variant?: 'default' | 'pill';
  emptyText?: string;
}

export const Select = ({
  value,
  onChange,
  placeholder = 'Выберите значение',
  options,
  disabled = false,
  id,
  name,
  ariaLabel,
  className,
  menuClassName,
  size = 'default',
  variant = 'default',
  emptyText = 'Нет вариантов',
}: IProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  useClickOutside({
    ref,
    onClickOutside: () => {
      if (isOpen) setIsOpen(false);
    },
  });

  useEffect(() => {
    if (disabled && isOpen) setIsOpen(false);
  }, [disabled, isOpen]);

  const handleSetValue = (nextValue: string) => {
    setIsOpen(false);
    if (nextValue !== value) onChange(nextValue);
  };

  const label = options.find((option) => option.value === value)?.label;

  return (
    <div
      ref={ref}
      className={clsx(
        styles.select,
        size === 'compact' && styles.compact,
        variant === 'pill' && styles.pill,
        disabled && styles.disabled,
        className,
      )}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && isOpen) {
          event.stopPropagation();
          setIsOpen(false);
        }
      }}
    >
      <button
        id={id}
        name={name}
        type='button'
        disabled={disabled}
        aria-label={ariaLabel ?? label ?? placeholder}
        aria-haspopup='listbox'
        aria-expanded={isOpen}
        onClick={() => {
          if (!disabled) setIsOpen((open) => !open);
        }}
        className={styles.selectPlaceholder}
      >
        <p>{label || placeholder}</p>
        <ChevronDown
          aria-hidden
          className={clsx(styles.icon, isOpen && styles.iconRotate)}
        />
      </button>
      <div
        className={clsx(
          styles.selectList,
          isOpen && styles.selectListOpen,
          menuClassName,
        )}
        role='listbox'
        aria-label={ariaLabel ?? label ?? placeholder}
      >
        <div className={styles.selectListContent}>
          {options.length ? (
            options.map((option) => (
              <button
                type='button'
                key={option.value}
                role='option'
                aria-selected={value === option.value}
                className={clsx(
                  styles.selectItem,
                  value === option.value && styles.selectItemActive,
                )}
                onClick={() => handleSetValue(option.value)}
              >
                {option.label}
              </button>
            ))
          ) : (
            <p className={styles.selectEmpty}>{emptyText}</p>
          )}
        </div>
      </div>
    </div>
  );
};
