'use client';

import Link from 'next/link';
import Script from 'next/script';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, Clock3, KeyRound, LoaderCircle, Mail, MailCheck, UserRound } from 'lucide-react';
import {
  loginAccount, loginWithGoogleToken, resendAuthOtp, startPasswordReset,
  startRegistration, submitAuthOtp,
} from '../../lib/api-client';
import { useAuthStore } from '../../store/useAuthStore';
import { AuthLogo } from './AuthBranding';
import { AuthInput, OtpInput, PasswordField, TermsConsent } from './AuthFields';
import { formatCountdown, otpTiming, parseChallenge, readChallenge, saveChallenge, watchChallenge } from './otp-challenge';
import { emptyRegistration, readRegistration, validateRegistration, type RegistrationField } from './registration-validation';
import { safeAuthReturn } from './useOpenAuth';

type Mode = 'login' | 'register' | 'verify-email' | 'forgot-password' | 'reset-password';
type Action = 'submit' | 'verify' | 'resend' | 'google';
type Failure = { message: string; code?: string };
const titles: Record<Mode, string> = {
  login: 'Chào mừng trở lại!',
  register: 'Tạo tài khoản',
  'verify-email': 'Xác thực email',
  'forgot-password': 'Quên mật khẩu?',
  'reset-password': 'Đặt lại mật khẩu',
};
const submitLabels: Record<Mode, string> = {
  login: 'Đăng nhập',
  register: 'Tiếp tục xác thực Email',
  'verify-email': 'Xác thực tài khoản',
  'forgot-password': 'Gửi mã xác thực',
  'reset-password': 'Đặt lại mật khẩu',
};

const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
type GoogleWindow = Window & {
  google?: { accounts: { id: {
    initialize(options: { client_id: string; callback: (result: { credential: string }) => void }): void;
    renderButton(element: HTMLElement, options: { theme: string; size: string; width?: number }): void;
  } } };
};

function RegistrationSteps({ verify, complete }: { verify: boolean; complete: boolean }) {
  return <ol className="auth-steps" aria-label="Tiến trình đăng ký">
    <li data-complete={verify} aria-current={!verify ? 'step' : undefined}><span>{verify ? <CheckCircle2 size={13} aria-label="Đã hoàn tất" /> : '1'}</span>Tài khoản</li>
    <li data-complete={complete} aria-current={verify && !complete ? 'step' : undefined}><span>{complete ? <CheckCircle2 size={13} aria-label="Đã hoàn tất" /> : '2'}</span>Xác thực email</li>
  </ol>;
}

export function AuthPortal({ mode }: { mode: Mode }) {
  const router = useRouter();
  const query = useSearchParams();
  const returnTo = safeAuthReturn(query.get('returnUrl'));
  const href = (path: string) => path + '?returnUrl=' + encodeURIComponent(returnTo);
  const register = mode === 'register';
  const login = mode === 'login';
  const forgot = mode === 'forgot-password';
  const reset = mode === 'reset-password';
  const needsOtp = reset || mode === 'verify-email';
  const restart = reset || forgot ? '/forgot-password' : '/register';
  const key = 'dmptify-challenge-' + (reset || forgot ? 'reset' : 'register');
  const raw = useSyncExternalStore(watchChallenge, () => readChallenge(key), () => undefined);
  const challenge = parseChallenge(raw);
  const challengeId = challenge?.challengeId;
  const [now, setNow] = useState(() => Date.now());
  const [action, setAction] = useState<Action | null>(null);
  const pending = useRef(false);
  const google = useRef<HTMLDivElement>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [blocked, setBlocked] = useState<{ id: string; reason: 'expired' | 'attempts' } | null>(null);
  const [resent, setResent] = useState(false);
  const [success, setSuccess] = useState('');
  const [formErrors, setFormErrors] = useState(() => validateRegistration(emptyRegistration));
  const [touched, setTouched] = useState<Partial<Record<RegistrationField, boolean>>>({});
  const acceptSession = useAuthStore(s => s.acceptSession);

  useEffect(() => {
    if (!needsOtp || !challengeId) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [needsOtp, challengeId]);

  const timing = challenge ? otpTiming(challenge, now) : null;
  const wait = timing?.wait ?? 0;
  const expired = !!challenge && (timing?.expires === 0 || (blocked?.id === challenge.challengeId && blocked.reason === 'expired'));
  const locked = !!challenge && blocked?.id === challenge.challengeId && blocked.reason === 'attempts';
  const invalidOtp = failure?.code === 'INVALID_OTP';
  const pendingVerification = failure?.code === 'EMAIL_NOT_VERIFIED';
  const busy = action !== null;
  const timingError = expired || locked;
  const canVerify = !!challenge && !timingError && !challenge.deliveryFailed;
  const invalidRegistration = register && Object.values(formErrors).some(Boolean);
  const emailTaken = register && failure?.code === 'EMAIL_ALREADY_EXISTS';
  const fieldError = (name: RegistrationField) => register && touched[name] ? formErrors[name] : undefined;

  function updateRegistration(form: HTMLFormElement) {
    const errors = validateRegistration(readRegistration(form));
    setFormErrors(errors);
    return errors;
  }

  async function run(nextAction: Action, task: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setAction(nextAction);
    setFailure(null);
    setResent(false);
    try { await task(); }
    catch { setFailure({ message: 'Không thể hoàn tất yêu cầu. Vui lòng thử lại.' }); }
    finally {
      pending.current = false;
      setAction(null);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (needsOtp && !canVerify) return;
    if (register) {
      const errors = updateRegistration(event.currentTarget);
      const firstError = (Object.keys(errors) as RegistrationField[]).find(field => errors[field]);
      if (firstError) {
        setTouched({ fullName: true, email: true, password: true, confirm: true, terms: true });
        event.currentTarget.querySelector<HTMLInputElement>(`[name="${firstError}"]`)?.focus();
        return;
      }
    }
    const fields = new FormData(event.currentTarget);
    const read = (name: string) => String(fields.get(name) ?? '');
    void run(needsOtp ? 'verify' : 'submit', async () => {
      const password = read('password');
      if ((register || reset) && password !== read('confirm')) {
        setFailure({ code: 'PASSWORD_MISMATCH', message: 'Hai mật khẩu chưa trùng khớp.' });
        return;
      }
      if (login) {
        const remember = fields.has('remember');
        const response = await loginAccount({ email: read('email'), password, rememberMe: remember });
        if (!response.ok) {
          setFailure({ code: response.code, message: response.statusCode === 401 ? 'Email hoặc mật khẩu không đúng.' : response.error });
          return;
        }
        acceptSession(response.data.accessToken, response.data.user, remember);
        router.replace(returnTo);
        return;
      }
      if (needsOtp && challenge) {
        const response = await submitAuthOtp(challenge.challengeId, read('otp'), reset ? password : undefined);
        if (!response.ok) {
          if (response.code === 'OTP_EXPIRED' || response.code === 'OTP_ATTEMPTS_EXCEEDED') {
            setBlocked({ id: challenge.challengeId, reason: response.code === 'OTP_EXPIRED' ? 'expired' : 'attempts' });
          }
          setFailure({ code: response.code, message: response.error });
          return;
        }
        if (response.data?.verified !== true) {
          setFailure({ message: 'Máy chủ chưa xác nhận yêu cầu. Vui lòng thử lại.' });
          return;
        }
        saveChallenge(key);
        setSuccess(reset ? 'Đã đặt lại mật khẩu. Bạn có thể đăng nhập bằng mật khẩu mới.' : 'Email đã được xác thực. Bạn có thể đăng nhập.');
        return;
      }
      const email = read('email');
      const response = register
        ? await startRegistration({ fullName: read('fullName'), email, password, acceptTerms: fields.has('terms') })
        : await startPasswordReset(email);
      if (!response.ok) { setFailure({ code: response.code, message: response.error }); return; }
      if (!response.data || !saveChallenge(key, response.data)) {
        setFailure({ message: 'Máy chủ trả về yêu cầu xác thực thiếu email hoặc thời hạn. Vui lòng thử lại.' });
        return;
      }
      router.push(href(register ? '/verify-email' : '/reset-password'));
    });
  }

  function resend() {
    if (!challenge || wait > 0) return;
    void run('resend', async () => {
      const response = await resendAuthOtp(challenge.challengeId, reset);
      if (!response.ok) { setFailure({ code: response.code, message: response.error }); return; }
      if (!response.data || !saveChallenge(key, response.data)) {
        setFailure({ message: 'Không nhận được thông tin mã mới. Vui lòng tạo lại yêu cầu.' });
        return;
      }
      setBlocked(null);
      setResent(!response.data.deliveryFailed);
    });
  }

  function renderGoogle() {
    const googleId = (window as GoogleWindow).google?.accounts.id;
    if (!googleId || !googleClientId || !google.current) return;
    googleId.initialize({
      client_id: googleClientId,
      callback: ({ credential }) => void run('google', async () => {
        const response = await loginWithGoogleToken(credential);
        if (!response.ok) { setFailure({ message: 'Đăng nhập Google chưa thành công. Vui lòng thử lại hoặc dùng email.' }); return; }
        acceptSession(response.data.accessToken, response.data.user, false);
        router.replace(returnTo);
      }),
    });
    googleId.renderButton(google.current, { theme: 'outline', size: 'large', width: Math.floor(google.current.clientWidth) });
  }

  return <section className="auth-form-card" aria-labelledby="auth-title">
    <Link className="auth-back" href={forgot ? href('/login') : returnTo}><ArrowLeft size={16} />{forgot ? 'Quay lại đăng nhập' : 'Về trang nghe nhạc'}</Link>
    <AuthLogo compact />
    {(register || mode === 'verify-email') && (register || challenge || success) && <RegistrationSteps verify={needsOtp} complete={!!success} />}
    <header className="auth-heading">
      {(forgot || needsOtp) && <span className="auth-heading-icon" aria-hidden="true">{forgot ? <KeyRound size={21} /> : <MailCheck size={21} />}</span>}
      <div><h1 id="auth-title">{titles[mode]}</h1>
        {login && <p>Đăng nhập để trở lại thư viện nhạc của bạn.</p>}
        {forgot && <p>Nhập email tài khoản. Nếu đủ điều kiện, bạn sẽ nhận mã 6 chữ số để đặt lại mật khẩu.</p>}
      </div>
    </header>
    {failure && !emailTaken && failure.code !== 'PASSWORD_MISMATCH' && !(timingError && (failure.code === 'OTP_EXPIRED' || failure.code === 'OTP_ATTEMPTS_EXCEEDED')) && <div className="auth-error" role="alert">
      <AlertCircle size={17} aria-hidden="true" /><div>{failure.message}
      {pendingVerification && <> <Link href={href(challenge ? '/verify-email' : '/register')}>Tiếp tục xác thực</Link></>}</div>
    </div>}
    {success ? <div className="auth-success" role="status"><CheckCircle2 size={18} aria-hidden="true" /><div>{success} <Link href={href('/login')}>Đăng nhập</Link></div></div>
    : needsOtp && raw === undefined ? <p role="status">Đang kiểm tra yêu cầu xác thực…</p>
    : needsOtp && !challenge ? <div className="auth-notice">
      <p>Chưa có yêu cầu xác thực hợp lệ trong tab này.</p>
      <Link href={href(restart)}>{reset ? 'Yêu cầu mã đặt lại mật khẩu' : 'Quay lại đăng ký'}</Link>
    </div>
    : <form onSubmit={submit} aria-busy={busy} noValidate={register}
      onFocus={register ? event => updateRegistration(event.currentTarget) : undefined}
      onInput={register ? event => {
        updateRegistration(event.currentTarget);
        if (event.target instanceof HTMLInputElement && event.target.name === 'email' && emailTaken) setFailure(null);
      } : undefined}
      onBlur={register ? event => {
        if (!(event.target instanceof HTMLInputElement)) return;
        const name = event.target.name as RegistrationField;
        if (!(name in emptyRegistration)) return;
        updateRegistration(event.currentTarget);
        setTouched(previous => ({ ...previous, [name]: true }));
      } : undefined}>
      {register && <AuthInput label="Họ và tên" name="fullName" placeholder="Nhập họ và tên" autoComplete="name" leading={<UserRound size={18} />}
        required maxLength={120} error={fieldError('fullName')} />}
      {!needsOtp && <AuthInput label="Email" type="email" name="email" placeholder="ban@example.com" autoComplete={login ? 'username' : 'email'}
        leading={<Mail size={18} />} required maxLength={255} error={emailTaken ? failure?.message : fieldError('email')} />}
      {needsOtp && challenge && <>
        <p>{reset ? 'Nếu đủ điều kiện, mã sẽ được gửi đến ' : challenge.deliveryFailed ? 'Địa chỉ xác thực ' : 'Mã xác thực đã được gửi đến '}<strong>{challenge.emailMasked}</strong>.</p>
        {challenge.deliveryFailed && <div role="alert" className="auth-error"><AlertCircle size={17} aria-hidden="true" />Gửi email chưa thành công. Hãy thử gửi lại mã.</div>}
        {resent && <div className="auth-success" role="status"><CheckCircle2 size={17} aria-hidden="true" />{reset ? 'Đã tiếp nhận yêu cầu gửi lại mã.' : 'Mã mới đã được gửi.'}</div>}
        {!challenge.deliveryFailed && <p className="auth-clock" role={timingError ? 'status' : undefined}>
          <Clock3 size={16} aria-hidden="true" />{expired ? 'Mã đã hết hạn. Hãy yêu cầu mã mới.' : locked ? 'Đã vượt quá số lần thử. Hãy yêu cầu mã mới.' : <>Mã còn hiệu lực <strong>{formatCountdown(timing?.expires ?? 0)}</strong></>}
        </p>}
        {canVerify && <OtpInput key={challenge.challengeId + ':' + challenge.serverTime} invalid={invalidOtp} />}
      </>}
      {(login || register || (reset && canVerify)) && <PasswordField isNew={!login} strength={!login} label={reset ? 'Mật khẩu mới' : 'Mật khẩu'} error={fieldError('password')} />}
      {(register || (reset && canVerify)) && <PasswordField name="confirm" label="Xác nhận mật khẩu" isNew
        error={failure?.code === 'PASSWORD_MISMATCH' ? failure.message : fieldError('confirm')}
        matched={register && !formErrors.confirm && !formErrors.password} />}
      {login && <div className="auth-options">
        <label><input type="checkbox" name="remember" /> Ghi nhớ đăng nhập</label>
        <Link href={href('/forgot-password')}>Quên mật khẩu?</Link>
      </div>}
      {register && <TermsConsent error={fieldError('terms')} />}
      {invalidRegistration && <p className="auth-submit-hint" id="auth-submit-hint">Hoàn tất thông tin tài khoản và đồng ý điều khoản để tiếp tục.</p>}
      {(!needsOtp || canVerify) && <button className="auth-submit" disabled={busy || invalidRegistration} type="submit"
        aria-describedby={invalidRegistration ? 'auth-submit-hint' : undefined} data-loading={busy && action !== 'resend'}>
        {busy && action !== 'resend' ? <><LoaderCircle size={17} aria-hidden="true" />{action === 'verify' ? 'Đang xác thực…' : register ? 'Đang gửi mã xác thực…' : forgot ? 'Đang gửi yêu cầu…' : 'Đang xử lý…'}</> : submitLabels[mode]}
      </button>}
      {needsOtp && <div className="auth-options">
        <button type="button" onClick={resend} disabled={busy || wait > 0}>{action === 'resend' ? 'Đang gửi lại…' : wait ? 'Gửi lại sau ' + formatCountdown(wait) : 'Gửi lại mã'}</button>
        <Link href={href(restart)}>Đổi email</Link>
      </div>}
    </form>}
    {(login || register) && googleClientId && <>
      <div ref={google} className="auth-google" />
      <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" onReady={renderGoogle}
        onError={() => setFailure({ message: 'Không tải được đăng nhập Google. Bạn vẫn có thể dùng email.' })} />
    </>}
    {!success && !forgot && <p className="auth-footer">{login ? <>Chưa có tài khoản? <Link href={href('/register')}>Đăng ký ngay</Link></> : <Link href={href('/login')}>Quay lại đăng nhập</Link>}</p>}
  </section>;
}
