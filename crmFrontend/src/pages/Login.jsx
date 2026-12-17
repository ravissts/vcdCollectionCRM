
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { loginUser, requestPasswordAssistance } from "../services/authService";
import brandLogo from "../assets/italian-bagga-transparent.png";

const loginErrorKeys = new Map([
  ["Email, password and role are required", "login.errors.required"],
  ["Invalid user role", "login.errors.invalidRole"],
  ["Invalid email or password", "login.errors.invalidCredentials"],
  ["Selected role does not match your account", "login.errors.roleMismatch"],
  ["Your account is inactive. Contact Admin.", "login.errors.inactive"],
]);

export function ForgotPasswordDialog({ email, setEmail, status, busy, onClose, onSubmit }) {
  const { t } = useTranslation();
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
      <div role="dialog" aria-modal="true" aria-labelledby="forgot-password-title" className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl">
        <h2 id="forgot-password-title" className="text-lg font-semibold text-[#252525]">{t("login.forgotPassword", { defaultValue: "Forgot Password?" })}</h2>
        <p className="mt-3 text-sm text-[#555149]">{t("login.forgotMessage", { defaultValue: "Please contact your Admin to reset your password." })}</p>
        <form onSubmit={(event) => { event.preventDefault(); onSubmit(email); }} className="mt-4 space-y-3">
          <label htmlFor="forgot-password-email" className="block text-sm font-medium">{t("login.forgotEmail", { defaultValue: "Your email address" })}</label>
          <input id="forgot-password-email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} disabled={busy} className="w-full rounded-md border border-[#E4E0D8] px-3 py-2 text-sm" />
          {status && <p role="status" className="text-sm text-[#555149]">{status}</p>}
          <div className="flex justify-end gap-3">
            <button type="button" onClick={onClose} className="rounded-md px-3 py-2 text-sm">{t("login.forgotClose", { defaultValue: "Close" })}</button>
            <button type="submit" disabled={busy} className="rounded-md bg-[#24231F] px-3 py-2 text-sm text-white disabled:opacity-60">{busy ? t("login.forgotSending", { defaultValue: "Sending..." }) : t("login.forgotSend", { defaultValue: "Notify Admin" })}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Login({ onLogin }) {
  const { t, i18n } = useTranslation();
  const [role, setRole] = useState("Admin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotStatus, setForgotStatus] = useState("");
  const [forgotBusy, setForgotBusy] = useState(false);

  const sendAssistanceRequest = async (address) => {
    setForgotBusy(true);
    setForgotStatus("");
    try {
      await requestPasswordAssistance(address.trim());
      setForgotStatus(t("login.forgotSent", { defaultValue: "If the email belongs to a sales member, the request has been sent." }));
    } catch (error) {
      setForgotStatus(t("login.forgotFailed", { defaultValue: "Unable to send request. Please contact your Admin." }));
    } finally { setForgotBusy(false); }
  };

  const openForgotPassword = () => {
    const address = email.trim();
    setForgotEmail(address);
    setForgotStatus("");
    setForgotOpen(true);
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) void sendAssistanceRequest(address);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage("");

    if (!email.trim() || !password) {
      setMessage("login.errors.required");
      return;
    }

    try {
      setLoading(true);

      const response = await loginUser({
        role,
        email: email.trim(),
        password,
      });

      // Open Dashboard after successful login
      onLogin(response.user);

    } catch (error) {
      setMessage(loginErrorKeys.get(error.message) ?? "login.errors.failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#171613] flex items-center justify-center px-4 py-5">
      <div className="w-full max-w-[370px] bg-[#FFFEFA] rounded-xl px-6 py-6 shadow-xl">

        {/* Heading */}
        <div className="mb-5">
          <div className="flex justify-end"><select aria-label={t("navbar.selectLanguage")} value={i18n.resolvedLanguage || "en"} onChange={(event) => i18n.changeLanguage(event.target.value)} className="rounded-md border border-[#E4E0D8] px-2 py-1 text-xs"><option value="en">English</option><option value="zh-CN">简体中文</option><option value="ja">日本語</option></select></div>
          <img src={brandLogo} alt="Italian Bagga by VCD Collections" className="mb-3 h-24 w-32 object-contain" />
          <h1 className="text-[23px] font-bold text-[#252525] tracking-tight">
            {t("app.name")}
          </h1>

          <p className="text-xs text-[#858078] mt-1">
            {t("login.subtitle")}
          </p>

          <div className="w-9 h-[2px] bg-[#B99550] mt-3"></div>
        </div>

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">

          {/* Role */}
          <div>
            <label className="block text-xs font-semibold text-[#393732] mb-1.5">
              {t("login.selectRole")}
            </label>

            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              disabled={loading}
              className="w-full h-10 px-3 bg-white border border-[#E4E0D8] rounded-md text-sm text-[#252525] outline-none focus:border-[#B99550] disabled:opacity-60"
            >
              <option value="Admin">{t("roles.Admin")}</option>
              <option value="Team Leader">{t("roles.Team Leader")}</option>
              <option value="Sales Executive">{t("roles.Sales Executive")}</option>
            </select>
          </div>

          {/* Email */}
          <div>
            <label className="block text-xs font-semibold text-[#393732] mb-1.5">
              {t("login.email")}
            </label>

            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t("login.emailPlaceholder")}
              onInvalid={(event) => {
                event.preventDefault();
                setMessage("login.errors.invalidEmail");
              }}
              disabled={loading}
              className="w-full h-10 px-3 bg-white border border-[#E4E0D8] rounded-md text-sm text-[#252525] placeholder:text-[#A6A198] outline-none focus:border-[#B99550] disabled:opacity-60"
            />
          </div>

          {/* Password */}
          <div>
            <label className="block text-xs font-semibold text-[#393732] mb-1.5">
              {t("login.password")}
            </label>

            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t("login.passwordPlaceholder")}
                disabled={loading}
                className="w-full h-10 px-3 pr-14 bg-white border border-[#E4E0D8] rounded-md text-sm text-[#252525] placeholder:text-[#A6A198] outline-none focus:border-[#B99550] disabled:opacity-60"
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                disabled={loading}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-[#A1844B]"
              >
                {t(showPassword ? "login.hidePassword" : "login.showPassword")}
              </button>
            </div>
          </div>

          <div className="text-right">
            <button type="button" onClick={openForgotPassword} className="text-xs font-medium text-[#80683D] hover:underline">{t("login.forgotPassword", { defaultValue: "Forgot Password?" })}</button>
          </div>

          {/* Error Message */}
          {message && (
            <p className="text-xs text-center text-red-600">
              {t(message)}
            </p>
          )}

          {/* Sign In */}
          <button
            type="submit"
            disabled={loading}
            className="w-full h-10 bg-[#24231F] hover:bg-[#B99550] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-md transition-colors duration-200"
          >
            {t(loading ? "login.signingIn" : "login.signIn")}
          </button>

        </form>

        {forgotOpen && <ForgotPasswordDialog email={forgotEmail} setEmail={setForgotEmail} status={forgotStatus} busy={forgotBusy} onClose={() => setForgotOpen(false)} onSubmit={sendAssistanceRequest} />}

        {/* Footer */}
        <div className="mt-4 pt-3 border-t border-[#EAE6DE] text-center">
          <p className="text-[10px] text-[#858078]">
          {t("login.authorizedOnly")}
          </p>
        </div>

      </div>
    </div>
  );
}

export default Login;
