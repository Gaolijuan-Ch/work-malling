import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle, HelpCircle, X } from 'lucide-react';

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────

type DialogType = 'alert' | 'confirm' | 'prompt';
type DialogVariant = 'default' | 'danger' | 'success';

interface DialogOptions {
  title?: string;
  content?: string;
  okText?: string;
  cancelText?: string;
  variant?: DialogVariant;
  placeholder?: string;
  defaultValue?: string;
}

interface DialogInstance {
  id: number;
  type: DialogType;
  options: DialogOptions;
  resolve: (value: any) => void;
}

// ─────────────────────────────────────────────
// Context
// ─────────────────────────────────────────────

interface DialogContextType {
  alert: (title: string, content?: string, opts?: DialogOptions) => Promise<void>;
  confirm: (title: string, content?: string, opts?: DialogOptions) => Promise<boolean>;
  prompt: (title: string, content?: string, opts?: DialogOptions) => Promise<string | null>;
}

const DialogContext = createContext<DialogContextType | null>(null);

// ─────────────────────────────────────────────
// Single Dialog UI
// ─────────────────────────────────────────────

const variantIconMap: Record<DialogVariant, React.ReactNode> = {
  default: <HelpCircle size={24} className="text-blue-500" />,
  danger:  <AlertCircle size={24} className="text-red-500" />,
  success: <CheckCircle size={24} className="text-green-500" />,
};

const DialogUI: React.FC<{
  inst: DialogInstance;
  onClose: (id: number, val: any) => void;
}> = ({ inst, onClose }) => {
  const { type, options } = inst;
  const [inputVal, setInputVal] = useState(options.defaultValue || '');
  const variant = options.variant || 'default';

  const okBtnClass =
    variant === 'danger'
      ? 'flex-1 py-3 text-sm rounded-xl font-medium text-white bg-red-500 active:bg-red-600'
      : 'flex-1 py-3 text-sm rounded-xl font-medium text-white bg-blue-600 active:bg-blue-700';

  const handleOk = () => {
    if (type === 'prompt') onClose(inst.id, inputVal);
    else if (type === 'confirm') onClose(inst.id, true);
    else onClose(inst.id, undefined);
  };

  const handleCancel = () => {
    if (type === 'confirm') onClose(inst.id, false);
    else if (type === 'prompt') onClose(inst.id, null);
    else onClose(inst.id, undefined);
  };

  return createPortal(
    <div className="custom-dialog-overlay" onClick={type === 'alert' ? handleOk : handleCancel}>
      <div className="custom-dialog-box" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-2.5">
            {variantIconMap[variant]}
            <h3 className="text-base font-bold text-gray-900 leading-tight">
              {options.title || (type === 'alert' ? '提示' : type === 'confirm' ? '确认' : '请输入')}
            </h3>
          </div>
          <button onClick={handleCancel} className="p-1 text-gray-400 hover:text-gray-600 transition-colors rounded-lg">
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        {options.content && (
          <p className="text-sm text-gray-600 mb-4 leading-relaxed">{options.content}</p>
        )}

        {/* Prompt input */}
        {type === 'prompt' && (
          <input
            autoFocus
            type="text"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleOk()}
            placeholder={options.placeholder || ''}
            className="form-input mb-4"
          />
        )}

        {/* Buttons */}
        <div className="flex gap-2 mt-2">
          {type !== 'alert' && (
            <button
              onClick={handleCancel}
              className="flex-1 py-3 text-sm rounded-xl font-medium text-gray-600 bg-gray-100 active:bg-gray-200"
            >
              {options.cancelText || '取消'}
            </button>
          )}
          <button onClick={handleOk} className={okBtnClass}>
            {options.okText || (type === 'alert' ? '确定' : '确认')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

// ─────────────────────────────────────────────
// Provider
// ─────────────────────────────────────────────

let _counter = 0;

export const CustomDialogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dialogs, setDialogs] = useState<DialogInstance[]>([]);

  const close = useCallback((id: number, val: any) => {
    setDialogs((prev) => {
      const inst = prev.find((d) => d.id === id);
      if (inst) inst.resolve(val);
      return prev.filter((d) => d.id !== id);
    });
  }, []);

  const open = useCallback(<T,>(type: DialogType, options: DialogOptions): Promise<T> => {
    return new Promise<T>((resolve) => {
      const id = ++_counter;
      setDialogs((prev) => [...prev, { id, type, options, resolve: resolve as (v: any) => void }]);
    });
  }, []);

  const ctx: DialogContextType = {
    alert: (title, content, opts) =>
      open<void>('alert', { title, content, ...opts }),
    confirm: (title, content, opts) =>
      open<boolean>('confirm', { title, content, ...opts }),
    prompt: (title, content, opts) =>
      open<string | null>('prompt', { title, content, ...opts }),
  };

  return (
    <DialogContext.Provider value={ctx}>
      {children}
      {dialogs.map((inst) => (
        <DialogUI key={inst.id} inst={inst} onClose={close} />
      ))}
    </DialogContext.Provider>
  );
};

// ─────────────────────────────────────────────
// Hook
// ─────────────────────────────────────────────

export function useDialog(): DialogContextType {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error('useDialog must be used within CustomDialogProvider');
  return ctx;
}

// ─────────────────────────────────────────────
// Convenience: Static singleton (optional, for legacy code)
// 可在非 React 组件里调用，但需要 Provider 已挂载
// ─────────────────────────────────────────────

let _staticCtx: DialogContextType | null = null;

export const DialogContextCapture: React.FC = () => {
  _staticCtx = useDialog();
  return null;
};

export const staticDialog = {
  alert: (...args: Parameters<DialogContextType['alert']>) => _staticCtx?.alert(...args) ?? Promise.resolve(),
  confirm: (...args: Parameters<DialogContextType['confirm']>) => _staticCtx?.confirm(...args) ?? Promise.resolve(false),
  prompt: (...args: Parameters<DialogContextType['prompt']>) => _staticCtx?.prompt(...args) ?? Promise.resolve(null),
};
