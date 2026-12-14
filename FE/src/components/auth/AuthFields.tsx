'use client';

import { useCallback, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Eye, EyeOff, LockKeyhole } from 'lucide-react';

export function AuthInput({ label, leading, trailing, helper, error, ...input }: ComponentProps<'input'> & {
  label: string; leading?: ReactNode; trailing?: ReactNode; helper?: ReactNode; error?: string;
}) {
  const id = useId();
  const describedBy = [input['aria-describedby'], helper && id + '-hint', error && id + '-error'].filter(Boolean).join(' ');
  return <div className="auth-field">
    <label htmlFor={id}>{label}</label>
    <div className="auth-input" data-leading={!!leading} data-trailing={!!trailing}>
      {leading && <span className="auth-input-leading" aria-hidden="true">{leading}</span>}
      <input {...input} id={id} aria-describedby={describedBy || undefined} aria-invalid={error ? true : input['aria-invalid']} />
      {trailing}
    </div>
    {helper && <div id={id + '-hint'}>{helper}</div>}
    {error && <p id={id + '-error'} className="auth-field-error">{error}</p>}
  </div>;
}

function PasswordStrength({ value }: { value: string }) {
  const variety = [/\p{Lu}/u, /\p{Ll}/u, /\p{N}/u, /[^\p{L}\p{N}\s]/u].filter(pattern => pattern.test(value)).length;
  const distinct = new Set(value.toLowerCase()).size;
  const score = !value ? 0 : value.length < 8 || distinct < 4 ? 1 :
    (value.length >= 14 && variety >= 3) || (value.length >= 18 && distinct >= 9) ? 4 :
    value.length >= 12 && (variety >= 2 || distinct >= 8) ? 3 : 2;
  const label = ['Chưa nhập', 'Yếu', 'Trung bình', 'Khá mạnh', 'Mạnh'][score];
  return <div className="auth-strength" data-score={score}>
    <span className="auth-strength-bars" aria-hidden="true">{[1, 2, 3, 4].map(part =>
      <span key={part} data-filled={part <= score} />)}</span>
    <div className="auth-strength-meta">
      <small>Độ mạnh: {label}</small>
      <small>8–128 ký tự</small>
    </div>
  </div>;
}

export function PasswordField({ name = 'password', label = 'Mật khẩu', isNew = false, strength = false, error, matched }: {
  name?: string; label?: string; isNew?: boolean; strength?: boolean; error?: string; matched?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const [value, setValue] = useState('');
  return <AuthInput label={label} name={name} required type={visible ? 'text' : 'password'}
    className="auth-password-input"
    leading={<LockKeyhole size={18} />}
    placeholder={name === 'confirm' ? 'Nhập lại mật khẩu' : isNew ? 'Tạo mật khẩu' : 'Nhập mật khẩu'}
    onChange={strength ? event => setValue(event.target.value) : undefined}
    minLength={isNew ? 8 : undefined} maxLength={128} error={error}
    autoComplete={isNew ? 'new-password' : 'current-password'}
    helper={strength ? <PasswordStrength value={value} /> : matched && <p className="auth-field-match">Mật khẩu trùng khớp.</p>}
    trailing={<button className="auth-input-action" type="button" onClick={() => setVisible(!visible)}
      aria-label={visible ? 'Ẩn ' + label.toLowerCase() : 'Hiện ' + label.toLowerCase()} aria-pressed={visible}>
      {visible ? <EyeOff size={18} /> : <Eye size={18} />}
    </button>} />;
}

export function OtpInput({ invalid }: { invalid: boolean }) {
  const [value, setValue] = useState('');
  const focusInput = useCallback((node: HTMLInputElement | null) => node?.focus({ preventScroll: true }), []);
  return <label className="auth-field auth-otp-field">
    Mã xác thực gồm 6 chữ số
    <span className="auth-otp">
      <input ref={focusInput}
        name="otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}"
        required value={value} aria-invalid={invalid}
        onChange={event => setValue(event.target.value.replace(/[^0-9]/g, '').slice(0, 6))} />
      <span className="auth-otp-grid" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => <span key={index} data-next={index === Math.min(value.length, 5)}>{value[index] ?? '·'}</span>)}
      </span>
    </span>
  </label>;
}

export function TermsConsent({ error }: { error?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [topic, setTopic] = useState<'terms' | 'privacy'>('terms');
  function open(next: typeof topic) {
    setTopic(next);
    dialog.current?.showModal();
  }
  return <>
    <div className="auth-terms">
      <input id="auth-terms" type="checkbox" name="terms" required aria-labelledby="auth-terms-links"
        aria-invalid={error ? true : undefined} aria-describedby={error ? 'auth-terms-error' : undefined} />
      <div id="auth-terms-links"><label htmlFor="auth-terms">Tôi đồng ý với </label>
        <button type="button" className="auth-text-link" onClick={() => open('terms')}>Điều khoản sử dụng</button>
        {' và '}<button type="button" className="auth-text-link" onClick={() => open('privacy')}>Chính sách bảo mật</button>.
        {error && <p id="auth-terms-error" className="auth-field-error">{error}</p>}
      </div>
    </div>
    <dialog ref={dialog} className="auth-policy" aria-labelledby="auth-policy-title">
      <h2 id="auth-policy-title">{topic === 'terms' ? 'Điều khoản sử dụng' : 'Chính sách bảo mật'}</h2>
      <p>{topic === 'terms'
        ? 'Dùng email bạn có quyền truy cập và giữ kín mật khẩu, mã xác thực.'
        : 'DMPTiFy dùng email để xác nhận đăng ký, khôi phục tài khoản và gửi thông báo khi mật khẩu thay đổi.'}</p>
      <button type="button" className="auth-text-link" onClick={() => dialog.current?.close()}>Đóng</button>
    </dialog>
  </>;
}
