const normalizeMobile = (value) => String(value || "").trim().replace(/[\s().-]/g, "");

export function duplicateMemberMessage(users, data, currentId) {
  const email = String(data.email || "").trim().toLowerCase();
  const mobile = normalizeMobile(data.mobile);
  const others = users.filter((user) => String(user._id) !== String(currentId || ""));
  if (email && others.some((user) => String(user.email || "").trim().toLowerCase() === email)) return "Email already exists";
  if (mobile && others.some((user) => normalizeMobile(user.mobile) === mobile)) return "Mobile number already exists";
  return "";
}
