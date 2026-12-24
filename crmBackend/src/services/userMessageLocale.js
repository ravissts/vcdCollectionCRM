const chinese = {
  "Access denied. Please login first.": "访问被拒绝，请先登录。",
  "Invalid or expired token": "登录凭证无效或已过期。",
  "Active account required": "需要使用有效账户。",
  "Unable to verify account permissions": "无法验证账户权限。",
  "User management permission required": "需要用户管理权限。",
  "Only an Admin can assign the Admin role.": "只有管理员可以分配管理员角色。",
  "Only an Admin can modify an Admin account.": "只有管理员可以修改管理员账户。",
  "You cannot deactivate your own account.": "您不能停用自己的账户。",
  "Name, email, password and role are required": "姓名、邮箱、密码和角色为必填项。",
  "Invalid email, mobile number or password": "邮箱、手机号码或密码无效。",
  "Please enter a valid email address.": "请输入有效的电子邮箱。",
  "Mobile number must contain 10 or 11 digits.": "手机号码必须为 10 或 11 位数字。",
  "Password must contain at least 8 characters": "密码至少需要 8 个字符。",
  "Email already exists": "电子邮箱已存在。",
  "Mobile number already exists": "手机号码已存在。",
  "Select a valid, active user role": "请选择有效且启用的用户角色。",
  "Admin access required to assign a team leader": "分配团队负责人需要管理员权限。",
  "Only Sales Executives can have a team leader": "只有销售专员可以分配团队负责人。",
  "Select an active Team Leader": "请选择启用的团队负责人。",
  "Account is inactive or unavailable": "账户已停用或不可用。",
  "User not found": "未找到用户。",
  "Please provide a valid status": "请提供有效状态。",
  "User created successfully": "用户创建成功。",
  "User updated successfully": "用户更新成功。",
  "User deleted successfully": "用户删除成功。",
  "User status updated successfully": "用户状态更新成功。",
  "Unable to create user": "无法创建用户。",
  "Unable to fetch users": "无法获取用户列表。",
  "Unable to fetch user": "无法获取用户详情。",
  "Unable to update user": "无法更新用户。",
  "Unable to delete user": "无法删除用户。",
  "Unable to update user status": "无法更新用户状态。",
};

function localizeUserMessage(message, language) {
  if (!/^zh(?:-CN)?(?:\s*[,;]|$)/i.test(String(language || ""))) return message;
  if (/^User validation failed:/i.test(message)) return "用户信息验证失败，请检查输入。";
  if (/^Cast to ObjectId failed/i.test(message)) return "用户编号无效。";
  return chinese[message] || message;
}

function localizeUserResponses(req, res, next) {
  const json = res.json.bind(res);
  res.json = (body) => {
    if (!body || typeof body !== "object" || typeof body.message !== "string") return json(body);
    const language = req.headers?.["accept-language"];
    let message = localizeUserMessage(body.message, language);
    if (res.statusCode >= 400 && message === body.message && /^zh(?:-CN)?(?:\s*[,;]|$)/i.test(String(language || ""))) message = "无法处理用户请求，请重试。";
    return json({ ...body, message });
  };
  res.vary("Accept-Language");
  next();
}

module.exports = { localizeUserMessage, localizeUserResponses };
