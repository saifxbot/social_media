'use client';

import React, { forwardRef, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AmanahIcon, AmanahSpinner } from '../AmanahPrimitives';
import { AmanahMenu, AmanahMenuItem } from '../amanah-menu';

export type AmanahFieldState = 'default' | 'error' | 'success';

export interface AmanahFormFieldProps {
  id?: string;
  label?: React.ReactNode;
  description?: React.ReactNode;
  message?: React.ReactNode;
  state?: AmanahFieldState;
  required?: boolean;
  disabled?: boolean;
  children: (ids: { id: string; descriptionId?: string; messageId?: string }) => React.ReactNode;
  className?: string;
}

export function AmanahFormField({
  id: providedId,
  label,
  description,
  message,
  state = 'default',
  required,
  disabled,
  children,
  className,
}: AmanahFormFieldProps) {
  const generatedId = useId();
  const id = providedId ?? `amanah-field-${generatedId}`;
  const descriptionId = description ? `${id}-description` : undefined;
  const messageId = message ? `${id}-message` : undefined;
  return (
    <div className={cn('amanah-input-wrapper flex w-full flex-col gap-2', className)}>
      {label && (
        <label
          htmlFor={id}
          className={cn(
            // Satellite-Input (239:12682): px-16, 10px/12 at 0.3px tracking,
            // coloured Grays/Gray — not the body text colour.
            'px-4 text-[10px] font-normal leading-3 tracking-[0.3px] text-[var(--amanah-field-placeholder)]',
            disabled && 'opacity-50',
          )}>
          {label}
          {required && (
            <span aria-hidden className="ms-1 text-[var(--amanah-danger)]">
              *
            </span>
          )}
        </label>
      )}
      {children({ id, descriptionId, messageId })}
      {description && (
        <p id={descriptionId} className="px-4 text-[11px] leading-4 text-[var(--amanah-text-muted)]">
          {description}
        </p>
      )}
      {message && (
        <p
          id={messageId}
          role={state === 'error' ? 'alert' : undefined}
          className={cn(
            'px-4 text-[11px] leading-4',
            state === 'error'
              ? 'text-[var(--amanah-danger)]'
              : state === 'success'
              ? 'text-[var(--amanah-success)]'
              : 'text-[var(--amanah-text-muted)]',
          )}>
          {message}
        </p>
      )}
    </div>
  );
}

interface SharedControlProps {
  label?: React.ReactNode;
  description?: React.ReactNode;
  message?: React.ReactNode;
  state?: AmanahFieldState;
  loading?: boolean;
  leadingElement?: React.ReactNode;
  trailingElement?: React.ReactNode;
}
const controlClasses = (state: AmanahFieldState, disabled?: boolean) =>
  cn(
    'amanah-input min-h-12 w-full rounded-[var(--amanah-radius-sm)] border-[0.5px] bg-[var(--amanah-field-bg)] px-4 text-sm leading-5 text-[var(--amanah-text)] outline-none transition-[border-color,box-shadow,background-color] placeholder:text-[var(--amanah-field-placeholder)] focus:border-[var(--amanah-primary)] focus:ring-2 focus:ring-[var(--amanah-focus-ring)] disabled:cursor-not-allowed disabled:bg-[var(--amanah-field-disabled-bg)] disabled:text-[var(--amanah-text-muted)]',
    state === 'default' && 'border-[var(--amanah-field-border)]',
    state === 'error' && 'border-[var(--amanah-danger)] focus:border-[var(--amanah-danger)]',
    state === 'success' && 'border-[var(--amanah-success)] focus:border-[var(--amanah-success)]',
    disabled && 'opacity-70',
  );

export interface AmanahInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'>,
    SharedControlProps {}
export const AmanahInput = forwardRef<HTMLInputElement, AmanahInputProps>(
  (
    {
      id,
      label,
      description,
      message,
      state = 'default',
      loading = false,
      leadingElement,
      trailingElement,
      disabled,
      required,
      className,
      ...props
    },
    ref,
  ) => (
    <AmanahFormField
      id={id}
      label={label}
      description={description}
      message={message}
      state={state}
      required={required}
      disabled={disabled}>
      {({ id: fieldId, descriptionId, messageId }) => (
        <div className="relative">
          {leadingElement && (
            <span className="pointer-events-none absolute inset-y-0 start-4 flex items-center">{leadingElement}</span>
          )}
          <input
            {...props}
            ref={ref}
            id={fieldId}
            disabled={disabled || loading}
            required={required}
            aria-invalid={state === 'error' || undefined}
            aria-describedby={[descriptionId, messageId].filter(Boolean).join(' ') || undefined}
            className={cn(
              controlClasses(state, disabled || loading),
              '[color-scheme:light] dark:[color-scheme:dark]',
              Boolean(leadingElement) && 'ps-11',
              Boolean(trailingElement || loading) && 'pe-11',
              className,
            )}
          />
          {(trailingElement || loading) && (
            <span className="absolute inset-y-0 end-4 flex items-center">
              {loading ? <AmanahSpinner size="small" /> : trailingElement}
            </span>
          )}
        </div>
      )}
    </AmanahFormField>
  ),
);
AmanahInput.displayName = 'AmanahInput';

export interface AmanahTextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement>,
    Omit<SharedControlProps, 'leadingElement' | 'trailingElement' | 'loading'> {}
export const AmanahTextarea = forwardRef<HTMLTextAreaElement, AmanahTextareaProps>(
  ({ id, label, description, message, state = 'default', disabled, required, className, ...props }, ref) => (
    <AmanahFormField
      id={id}
      label={label}
      description={description}
      message={message}
      state={state}
      required={required}
      disabled={disabled}>
      {({ id: fieldId, descriptionId, messageId }) => (
        <textarea
          {...props}
          ref={ref}
          id={fieldId}
          disabled={disabled}
          required={required}
          aria-invalid={state === 'error' || undefined}
          aria-describedby={[descriptionId, messageId].filter(Boolean).join(' ') || undefined}
          className={cn(controlClasses(state, disabled), 'min-h-28 resize-y py-3', className)}
        />
      )}
    </AmanahFormField>
  ),
);
AmanahTextarea.displayName = 'AmanahTextarea';

type AmanahSelectOption = {
  value: string;
  label: React.ReactNode;
  disabled?: boolean;
};

function collectSelectOptions(children: React.ReactNode): AmanahSelectOption[] {
  const options: AmanahSelectOption[] = [];
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    if (child.type === 'option') {
      const optionProps = child.props as React.OptionHTMLAttributes<HTMLOptionElement>;
      options.push({
        value: String(optionProps.value ?? ''),
        label: optionProps.children,
        disabled: Boolean(optionProps.disabled),
      });
      return;
    }
    if (child.type === 'optgroup') {
      const groupProps = child.props as React.OptgroupHTMLAttributes<HTMLOptGroupElement>;
      options.push(...collectSelectOptions(groupProps.children));
    }
  });
  return options;
}

export interface AmanahSelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement>,
    Omit<SharedControlProps, 'leadingElement' | 'trailingElement' | 'loading'> {
  /** Extra classes for the dropdown list, e.g. to re-theme it for a page that doesn't use Amanah tokens. */
  menuClassName?: string;
}
export const AmanahSelect = forwardRef<HTMLSelectElement, AmanahSelectProps>(
  (
    {
      id,
      label,
      description,
      message,
      state = 'default',
      disabled,
      required,
      className,
      children,
      value,
      defaultValue,
      onChange,
      onBlur,
      multiple,
      menuClassName,
      ...props
    },
    ref,
  ) => {
    const options = useMemo(() => collectSelectOptions(children), [children]);
    const isControlled = value !== undefined;
    const [uncontrolledValue, setUncontrolledValue] = useState(String(defaultValue ?? ''));
    const selectedValue = isControlled ? String(value ?? '') : uncontrolledValue;
    const [open, setOpen] = useState(false);
    const [highlightedIndex, setHighlightedIndex] = useState(0);
    const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number } | null>(null);
    const wrapperRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const listId = useId();

    const selectedOption = options.find((option) => option.value === selectedValue);
    const displayLabel = selectedOption?.label ?? selectedOption?.value ?? '';
    const isPlaceholder = !selectedValue;

    const updateMenuPosition = useCallback(() => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const maxHeight = 240;
      const gap = 4;
      const openUpward = window.innerHeight - rect.bottom < maxHeight + gap && rect.top > maxHeight;
      setMenuPos({
        top: openUpward ? rect.top - maxHeight - gap : rect.bottom + gap,
        left: rect.left,
        width: rect.width,
      });
    }, []);

    useLayoutEffect(() => {
      if (!open) return undefined;
      updateMenuPosition();
      const selectedIndex = Math.max(
        0,
        options.findIndex((option) => option.value === selectedValue),
      );
      setHighlightedIndex(selectedIndex);
      window.addEventListener('resize', updateMenuPosition);
      window.addEventListener('scroll', updateMenuPosition, true);
      return () => {
        window.removeEventListener('resize', updateMenuPosition);
        window.removeEventListener('scroll', updateMenuPosition, true);
      };
    }, [open, options, selectedValue, updateMenuPosition]);

    useEffect(() => {
      if (!open) return undefined;
      // Capture phase: Radix RemoveScroll sets body pointer-events:none; we still
      // need reliable outside-dismiss when the menu itself is pointer-events:auto.
      const handlePointerDown = (event: PointerEvent) => {
        const target = event.target as Node | null;
        if (!target) return;
        if (wrapperRef.current?.contains(target) || listRef.current?.contains(target)) return;
        setOpen(false);
      };
      const handleEscape = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          setOpen(false);
          triggerRef.current?.focus();
        }
      };
      document.addEventListener('pointerdown', handlePointerDown, true);
      document.addEventListener('keydown', handleEscape);
      return () => {
        document.removeEventListener('pointerdown', handlePointerDown, true);
        document.removeEventListener('keydown', handleEscape);
      };
    }, [open]);

    // Radix Dialog's RemoveScroll preventDefaults wheel events outside DialogContent.
    // Portaled menus are outside that shard, so we apply scroll manually.
    useEffect(() => {
      if (!open || !menuPos) return undefined;
      const scrollEl = listRef.current;
      if (!scrollEl) return undefined;

      const onWheel = (event: WheelEvent) => {
        const maxScrollTop = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
        if (maxScrollTop > 0) {
          scrollEl.scrollTop = Math.min(maxScrollTop, Math.max(0, scrollEl.scrollTop + event.deltaY));
        }
        event.preventDefault();
        event.stopPropagation();
      };

      scrollEl.addEventListener('wheel', onWheel, { passive: false });
      return () => scrollEl.removeEventListener('wheel', onWheel);
    }, [open, menuPos]);

    const commitValue = useCallback(
      (next: string) => {
        if (!isControlled) setUncontrolledValue(next);
        onChange?.({
          target: { value: next, name: props.name },
        } as React.ChangeEvent<HTMLSelectElement>);
        setOpen(false);
      },
      [isControlled, onChange, props.name],
    );

    const moveHighlight = useCallback(
      (direction: 1 | -1) => {
        if (options.length === 0) return;
        setHighlightedIndex((current) => {
          let next = current;
          for (let i = 0; i < options.length; i += 1) {
            next = (next + direction + options.length) % options.length;
            if (!options[next]?.disabled) return next;
          }
          return current;
        });
      },
      [options],
    );

    const handleTriggerClick = useCallback(() => {
      if (!disabled) setOpen((prev) => !prev);
    }, [disabled]);

    const handleTriggerKeyDown = useCallback(
      (event: React.KeyboardEvent<HTMLButtonElement>) => {
        if (disabled) return;
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          if (!open) setOpen(true);
          else moveHighlight(1);
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          if (!open) setOpen(true);
          else moveHighlight(-1);
        } else if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          if (!open) setOpen(true);
          else {
            const option = options[highlightedIndex];
            if (option && !option.disabled) commitValue(option.value);
          }
        } else if (event.key === 'Home') {
          event.preventDefault();
          setHighlightedIndex(0);
        } else if (event.key === 'End') {
          event.preventDefault();
          setHighlightedIndex(Math.max(0, options.length - 1));
        }
      },
      [commitValue, disabled, highlightedIndex, moveHighlight, open, options],
    );

    const handleOptionMouseEnter = useCallback((event: React.MouseEvent<HTMLElement>) => {
      const index = Number(event.currentTarget.dataset.index);
      if (!Number.isNaN(index)) setHighlightedIndex(index);
    }, []);

    const selectOptionAtIndex = useCallback(
      (index: number) => {
        const option = options[index];
        if (option && !option.disabled) commitValue(option.value);
      },
      [commitValue, options],
    );

    // The menu is outside the modal's scroll-lock boundary. Handle touch scrolling
    // here too, and select only on a tap so a swipe does not close the menu.
    useEffect(() => {
      if (!open || !menuPos) return undefined;
      const scrollEl = listRef.current;
      if (!scrollEl) return undefined;
      let gesture: { x: number; y: number; lastY: number; moved: boolean; index: number | null } | null = null;

      const onTouchStart = (event: TouchEvent) => {
        if (event.touches.length !== 1) { gesture = null; return; }
        const touch = event.touches[0];
        const option = event.target instanceof Element ? event.target.closest('[data-index]') : null;
        gesture = { x: touch.clientX, y: touch.clientY, lastY: touch.clientY, moved: false,
          index: option ? Number(option.getAttribute('data-index')) : null };
      };
      const onTouchMove = (event: TouchEvent) => {
        if (!gesture || event.touches.length !== 1) return;
        const touch = event.touches[0];
        if (Math.abs(touch.clientY - gesture.y) > 8 || Math.abs(touch.clientX - gesture.x) > 8) {
          gesture.moved = true;
        }
        if (gesture.moved) {
          scrollEl.scrollTop += gesture.lastY - touch.clientY;
        }
        gesture.lastY = touch.clientY;
        event.preventDefault();
        event.stopPropagation();
      };
      const onTouchEnd = (event: TouchEvent) => {
        if (!gesture) return;
        event.preventDefault();
        event.stopPropagation();
        if (!gesture.moved && gesture.index !== null) selectOptionAtIndex(gesture.index);
        gesture = null;
      };
      const onTouchCancel = () => { gesture = null; };
      scrollEl.addEventListener('touchstart', onTouchStart, { passive: true });
      scrollEl.addEventListener('touchmove', onTouchMove, { passive: false });
      scrollEl.addEventListener('touchend', onTouchEnd, { passive: false });
      scrollEl.addEventListener('touchcancel', onTouchCancel);
      return () => {
        scrollEl.removeEventListener('touchstart', onTouchStart);
        scrollEl.removeEventListener('touchmove', onTouchMove);
        scrollEl.removeEventListener('touchend', onTouchEnd);
        scrollEl.removeEventListener('touchcancel', onTouchCancel);
      };
    }, [open, menuPos, selectOptionAtIndex]);

    // Commit on pointerdown so selection still works when a parent modal would
    // otherwise swallow the subsequent click (portaled menus + inert/aria-hidden).
    const handleOptionPointerDown = useCallback(
      (event: React.PointerEvent<HTMLElement>) => {
        if (event.pointerType === 'touch') return;
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        const index = Number(event.currentTarget.dataset.index);
        if (!Number.isNaN(index)) selectOptionAtIndex(index);
      },
      [selectOptionAtIndex],
    );

    const menuStyle = useMemo(
      () =>
        menuPos
          ? {
              position: 'fixed' as const,
              top: menuPos.top,
              left: menuPos.left,
              width: menuPos.width,
              // Above Radix dialog (z-50). pointer-events:auto is required because
              // react-remove-scroll sets pointer-events:none on body while a dialog is open.
              zIndex: 1000,
              pointerEvents: 'auto' as const,
            }
          : undefined,
      [menuPos],
    );

    const nativeSelectClassName = cn(
      controlClasses(state, disabled),
      'appearance-none pe-11 [color-scheme:light] dark:[color-scheme:dark] [&>option]:bg-[var(--amanah-surface)] [&>option]:text-[var(--amanah-text)]',
      className,
    );

    if (multiple) {
      return (
        <AmanahFormField
          id={id}
          label={label}
          description={description}
          message={message}
          state={state}
          required={required}
          disabled={disabled}>
          {({ id: fieldId, descriptionId, messageId }) => (
            <div className="relative">
              <select
                {...props}
                ref={ref}
                id={fieldId}
                multiple
                disabled={disabled}
                required={required}
                value={value}
                defaultValue={defaultValue}
                onChange={onChange}
                onBlur={onBlur}
                aria-invalid={state === 'error' || undefined}
                aria-describedby={[descriptionId, messageId].filter(Boolean).join(' ') || undefined}
                className={nativeSelectClassName}>
                {children}
              </select>
            </div>
          )}
        </AmanahFormField>
      );
    }

    return (
      <AmanahFormField
        id={id}
        label={label}
        description={description}
        message={message}
        state={state}
        required={required}
        disabled={disabled}>
        {({ id: fieldId, descriptionId, messageId }) => (
          <div ref={wrapperRef} className="relative">
            <select
              {...props}
              ref={ref}
              id={`${fieldId}-native`}
              tabIndex={-1}
              aria-hidden
              disabled={disabled}
              required={required}
              value={selectedValue}
              onChange={onChange}
              className="sr-only">
              {children}
            </select>
            <button
              ref={triggerRef}
              id={fieldId}
              type="button"
              disabled={disabled}
              aria-haspopup="listbox"
              aria-expanded={open}
              aria-controls={open ? listId : undefined}
              aria-invalid={state === 'error' || undefined}
              aria-describedby={[descriptionId, messageId].filter(Boolean).join(' ') || undefined}
              onBlur={onBlur as unknown as React.FocusEventHandler<HTMLButtonElement>}
              onClick={handleTriggerClick}
              onKeyDown={handleTriggerKeyDown}
              className={cn(nativeSelectClassName, 'flex items-center text-start')}>
              <span className={cn('block truncate', isPlaceholder && 'text-[var(--amanah-field-placeholder)]')}>
                {displayLabel || 'Select'}
              </span>
            </button>
            <span className="pointer-events-none absolute inset-y-0 end-4 flex items-center text-[var(--amanah-text-muted)]">
              <AmanahIcon size={16}>
                <ChevronDown className={cn('transition-transform', open && 'rotate-180')} />
              </AmanahIcon>
            </span>
            {open &&
              menuStyle &&
              createPortal(
                // data-amanah-select-menu: DialogContent ignores outside dismiss for this node.
                // data-react-aria-top-layer: react-aria modals skip inert/aria-hidden on this node.
                // pointer-events:auto (in menuStyle): defeats RemoveScroll body pointer-events:none.
                // Wheel is handled manually (see effect above) because RemoveScroll blocks it.
                <div
                  ref={listRef}
                  id={listId}
                  style={menuStyle}
                  data-amanah-select-menu=""
                  data-react-aria-top-layer=""
                  className="max-h-60 overflow-y-auto overscroll-contain rounded-[var(--amanah-radius-xs)]">
                  <AmanahMenu
                    fullWidth
                    role="listbox"
                    aria-labelledby={fieldId}
                    className={cn('!max-h-none !overflow-visible py-1', menuClassName)}>
                    {options.map((option, index) => {
                      const selected = option.value === selectedValue;
                      const highlighted = index === highlightedIndex;
                      return (
                        <AmanahMenuItem
                          key={option.value === '' ? '__placeholder' : option.value}
                          role="option"
                          aria-selected={selected}
                          selected={selected || highlighted}
                          disabled={option.disabled}
                          data-index={index}
                          onMouseEnter={handleOptionMouseEnter}
                          onPointerDown={handleOptionPointerDown}
                          trailing={selected ? <Check className="h-4 w-4 text-[var(--amanah-primary)]" /> : undefined}
                          className={cn(
                            '!px-4 !py-2.5 text-[var(--amanah-text)]',
                            highlighted && !selected && 'bg-[var(--amanah-hover)]',
                          )}>
                          {option.label}
                        </AmanahMenuItem>
                      );
                    })}
                  </AmanahMenu>
                </div>,
                document.body,
              )}
          </div>
        )}
      </AmanahFormField>
    );
  },
);
AmanahSelect.displayName = 'AmanahSelect';

export interface AmanahCheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: React.ReactNode;
  description?: React.ReactNode;
  state?: AmanahFieldState;
}
export const AmanahCheckbox = forwardRef<HTMLInputElement, AmanahCheckboxProps>(
  ({ id, label, description, state = 'default', disabled, className, ...props }, ref) => {
    const generatedId = useId();
    const fieldId = id ?? `amanah-checkbox-${generatedId}`;
    return (
      <label
        htmlFor={fieldId}
        className={cn(
          'inline-flex cursor-pointer items-start gap-3 text-sm text-[var(--amanah-text)] has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50',
          className,
        )}>
        <span className="relative mt-0.5 h-5 w-5 shrink-0">
          <input
            {...props}
            ref={ref}
            id={fieldId}
            type="checkbox"
            disabled={disabled}
            className={cn(
              'peer h-5 w-5 appearance-none rounded-md border bg-[var(--amanah-field-bg)] checked:border-[var(--amanah-primary)] checked:bg-[var(--amanah-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--amanah-focus-ring)]',
              state === 'error' ? 'border-[var(--amanah-danger)]' : 'border-[var(--amanah-field-border)]',
            )}
          />
          <Check
            aria-hidden
            className="pointer-events-none absolute inset-0 h-5 w-5 scale-75 text-[var(--amanah-on-primary)] opacity-0 peer-checked:opacity-100"
          />
        </span>
        <span>
          <span className="block leading-5">{label}</span>
          {description && (
            <span className="mt-0.5 block text-xs leading-4 text-[var(--amanah-text-muted)]">{description}</span>
          )}
        </span>
      </label>
    );
  },
);
AmanahCheckbox.displayName = 'AmanahCheckbox';
