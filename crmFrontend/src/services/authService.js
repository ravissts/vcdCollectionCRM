
import api from "./api";

export const loginUser = async (loginData) => {
  const data = await api("/auth/login", {
    method: "POST",
    body: JSON.stringify(loginData),
  });

  sessionStorage.setItem("token", data.token);
  sessionStorage.setItem("user", JSON.stringify(data.user));

  return data;
};
