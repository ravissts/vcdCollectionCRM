
import { useState } from "react";
import { loginUser } from "../services/authService";

function Login({ onLogin }) {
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
      setMessage("Please fill in all fields.");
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
      setMessage(error.message || "Login failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#171613] flex items-center justify-center px-4 py-5">
      <div className="w-full max-w-[370px] bg-[#FFFEFA] rounded-xl px-6 py-6 shadow-xl">

        {/* Heading */}
        <div className="mb-5">
          <h1 className="text-[23px] font-bold text-[#252525] tracking-tight">
            Interior CRM
          </h1>

          <p className="text-xs text-[#858078] mt-1">
            Interior Sales & Lead Management System
          </p>

          <div className="w-9 h-[2px] bg-[#B99550] mt-3"></div>
        </div>

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">

          {/* Role */}
          <div>
            <label className="block text-xs font-semibold text-[#393732] mb-1.5">
              Select Role
            </label>

            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              disabled={loading}
              className="w-full h-10 px-3 bg-white border border-[#E4E0D8] rounded-md text-sm text-[#252525] outline-none focus:border-[#B99550] disabled:opacity-60"
            >
              <option value="Admin">Admin</option>
              <option value="Team Leader">Team Leader</option>
              <option value="Sales Executive">Sales Executive</option>
            </select>
          </div>

          {/* Email */}
          <div>
            <label className="block text-xs font-semibold text-[#393732] mb-1.5">
              Email Address
            </label>

            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              disabled={loading}
              className="w-full h-10 px-3 bg-white border border-[#E4E0D8] rounded-md text-sm text-[#252525] placeholder:text-[#A6A198] outline-none focus:border-[#B99550] disabled:opacity-60"
            />
          </div>

          {/* Password */}
          <div>
            <label className="block text-xs font-semibold text-[#393732] mb-1.5">
              Password
            </label>

            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                disabled={loading}
                className="w-full h-10 px-3 pr-14 bg-white border border-[#E4E0D8] rounded-md text-sm text-[#252525] placeholder:text-[#A6A198] outline-none focus:border-[#B99550] disabled:opacity-60"
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                disabled={loading}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-[#A1844B]"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          {/* Error Message */}
          {message && (
            <p className="text-xs text-center text-red-600">
              {message}
            </p>
          )}

          {/* Sign In */}
          <button
            type="submit"
            disabled={loading}
            className="w-full h-10 bg-[#24231F] hover:bg-[#B99550] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-md transition-colors duration-200"
          >
            {loading ? "Signing In..." : "Sign In"}
          </button>

        </form>

        {/* Footer */}
        <div className="mt-4 pt-3 border-t border-[#EAE6DE] text-center">
          <p className="text-[10px] text-[#858078]">
            Authorized Personnel Only
          </p>
        </div>

      </div>
    </div>
  );
}

export default Login;
