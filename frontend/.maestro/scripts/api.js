const BACKEND = "http://localhost:8090/api/v1";
const E2E = "http://localhost:8090/api/e2e";
const WIREMOCK = "http://localhost:8095/__admin";
const TOXIPROXY = "http://localhost:8474";
const PASSWORD = "Passw0rd!e2e";

function uid() {
  const random = Math.floor(Math.random() * 1296)
    .toString(36)
    .padStart(2, "0");
  return Date.now().toString(36) + random;
}

function call(method, url, token, body) {
  const headers = { "Content-Type": "application/json" };
  if (token) {
    headers.Authorization = "Bearer " + token;
  }
  const config = { method: method, headers: headers };
  if (body !== undefined) {
    config.body = JSON.stringify(body);
  } else if (method !== "GET" && method !== "DELETE") {
    config.body = "";
  }
  const response = http.request(url, config);
  if (!response.ok) {
    throw new Error(
      method + " " + url + " -> " + response.status + " " + response.body,
    );
  }
  return response.body ? json(response.body) : null;
}

function register(prefix) {
  const username = (prefix + uid()).toLowerCase().slice(0, 30);
  const user = {
    username: username,
    email: username + "@example.com",
    password: PASSWORD,
    firstName: "E2e",
    lastName: prefix.charAt(0).toUpperCase() + prefix.slice(1),
  };
  const auth = call("POST", BACKEND + "/auth/register", null, {
    firstname: user.firstName,
    lastname: user.lastName,
    username: user.username,
    email: user.email,
    password: user.password,
  });
  user.token = auth.access_token;
  user.id = call("GET", BACKEND + "/users/me", user.token).id;
  return user;
}

function otp(email) {
  return call(
    "GET",
    E2E + "/password-reset-otp?email=" + encodeURIComponent(email),
  ).otp;
}

function verify(username) {
  call("PUT", E2E + "/users/" + encodeURIComponent(username) + "/verified");
}

function resetFaults() {
  call("POST", TOXIPROXY + "/reset");
  call("POST", WIREMOCK + "/mappings/reset");
}

output.api = {
  uid: uid,
  call: call,
  register: register,
  otp: otp,
  verify: verify,
  resetFaults: resetFaults,
  BACKEND: BACKEND,
};
