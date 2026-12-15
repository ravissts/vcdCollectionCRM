
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { loginUser } from "../services/authService";
import brandLogo from "../assets/italian-bagga-transparent.png";

const loginErrorKeys = new Map([
  ["Email, password and role are required", "login.errors.required"],
  ["Invalid user role", "login.errors.invalidRole"],
  ["Invalid email or password", "login.errors.invalidCredentials"],
  ["Selected role does not match your account", "login.errors.roleMismatch"],
  ["Your account is inactive. Contact Admin.", "login.errors.inactive"],
]);

function Login({ onLogin }) {
  const { t } = useTranslation();
  const [role, setRole] = useState("Admin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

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
