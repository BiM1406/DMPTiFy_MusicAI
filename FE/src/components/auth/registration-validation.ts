const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface RegistrationValues {
  fullName: string;
  email: string;
  password: string;
  confirm: string;
  terms: boolean;
}

export type RegistrationField = keyof RegistrationValues;

export const emptyRegistration: RegistrationValues = {
  fullName: '', email: '', password: '', confirm: '', terms: false,
};

export function readRegistration(form: HTMLFormElement): RegistrationValues {
  const values = new FormData(form);
  return {
    fullName: String(values.get('fullName') ?? '').trim(),
    email: String(values.get('email') ?? '').trim(),
    password: String(values.get('password') ?? ''),
    confirm: String(values.get('confirm') ?? ''),
    terms: values.has('terms'),
  };
}

export function validateRegistration(values: RegistrationValues) {
  return {
    fullName: !values.fullName ? 'Nhập họ và tên.' : values.fullName.length > 120 ? 'Họ và tên tối đa 120 ký tự.' : '',
    email: values.email.length > 255 || !emailPattern.test(values.email) ? 'Nhập địa chỉ email hợp lệ.' : '',
    password: values.password.length < 8 || values.password.length > 128 ? 'Mật khẩu cần từ 8 đến 128 ký tự.' : '',
    confirm: !values.confirm ? 'Nhập lại mật khẩu.' : values.confirm !== values.password ? 'Hai mật khẩu chưa trùng khớp.' : '',
    terms: values.terms ? '' : 'Bạn cần đồng ý với điều khoản để tiếp tục.',
  };
}
