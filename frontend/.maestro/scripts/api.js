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

function send(method, url, token, body) {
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
  return http.request(url, config);
}

function call(method, url, token, body) {
  const response = send(method, url, token, body);
  if (!response.ok) {
    throw new Error(
      method + " " + url + " -> " + response.status + " " + response.body,
    );
  }
  return response.body ? json(response.body) : null;
}

function status(method, url, token, body) {
  return send(method, url, token, body).status;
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

function expireOtp(email) {
  call(
    "PUT",
    E2E + "/password-reset-otp/expired?email=" + encodeURIComponent(email),
  );
}

function verify(username) {
  call("PUT", E2E + "/users/" + encodeURIComponent(username) + "/verified");
}

function befriend(sender, receiver) {
  const sent = call("POST", BACKEND + "/friend-requests", sender.token, {
    receiverId: receiver.id,
  });
  call(
    "POST",
    BACKEND + "/friend-requests/" + sent.requestId + "/accept",
    receiver.token,
  );
}

function request(sender, receiver) {
  return call("POST", BACKEND + "/friend-requests", sender.token, {
    receiverId: receiver.id,
  });
}

function rename(user, firstName, lastName) {
  call("PATCH", BACKEND + "/users/me", user.token, {
    firstName: firstName,
    lastName: lastName,
  });
  user.firstName = firstName;
  user.lastName = lastName;
}

function updateMe(user, changes) {
  return call("PATCH", BACKEND + "/users/me", user.token, changes);
}

function favorite(user, friend) {
  call("PUT", BACKEND + "/friends/" + friend.id + "/favorite", user.token);
}

function direct(user, other) {
  return call("PUT", BACKEND + "/chats/direct/" + other.id, user.token);
}

function message(user, chatId, text) {
  return call("POST", BACKEND + "/chats/" + chatId + "/messages", user.token, {
    text: text,
  });
}

function unfriend(user, friend) {
  call("DELETE", BACKEND + "/friends/" + friend.id, user.token);
}

function placeMessage(user, chatId, name, latitude, longitude) {
  return call("POST", BACKEND + "/chats/" + chatId + "/messages", user.token, {
    place: {
      osmId: null,
      name: name,
      address: null,
      osmKey: null,
      osmValue: null,
      latitude: latitude,
      longitude: longitude,
    },
  });
}

function routeMessage(user, chatId, routeId) {
  return call(
    "GET",
    BACKEND + "/chats/" + chatId + "/messages",
    user.token,
  ).find(function (message) {
    return message.type === "ROUTE" && message.route.id === routeId;
  });
}

function block(user, target) {
  call("PUT", BACKEND + "/blocks/" + target.id, user.token);
}

function group(owner, name, members) {
  return call("POST", BACKEND + "/chats/groups", owner.token, {
    name: name,
    memberIds: members.map(function (member) {
      return member.id;
    }),
  });
}

function route(user, chatId, name) {
  return call("POST", BACKEND + "/chats/" + chatId + "/routes", user.token, {
    name: name,
  });
}

function stop(user, routeId, name, latitude, longitude) {
  return call("POST", BACKEND + "/routes/" + routeId + "/stops", user.token, {
    place: { name: name, latitude: latitude, longitude: longitude },
  });
}

function finish(user, routeId, participants, visibility) {
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
  return call(
    "PUT",
    BACKEND + "/routes/" + routeId + "/completion",
    user.token,
    {
      finishedOn: yesterday.toISOString().slice(0, 10),
      participantIds: participants.map(function (participant) {
        return participant.id;
      }),
      visibility: visibility,
    },
  );
}

function finishedRoute(user, chatId, name, participants, visibility) {
  const created = route(user, chatId, name);
  stop(user, created.id, name + " start", 50.0617, 19.9373);
  stop(user, created.id, name + " end", 50.0515, 19.9446);
  finish(user, created.id, participants, visibility);
  return created;
}

function interests(user, routeId, categories) {
  return call(
    "PUT",
    BACKEND + "/routes/" + routeId + "/interests",
    user.token,
    {
      categories: categories,
    },
  );
}

function suggest(user, routeId) {
  return call(
    "POST",
    BACKEND + "/routes/" + routeId + "/suggestions",
    user.token,
    {},
  );
}

function offline() {
  call("POST", TOXIPROXY + "/proxies/backend", null, { enabled: false });
}

function slow(latency) {
  call("POST", TOXIPROXY + "/proxies/backend/toxics", null, {
    name: "slow",
    type: "latency",
    stream: "downstream",
    toxicity: 1,
    attributes: { latency: latency },
  });
}

function fail(urlPath, status) {
  call("POST", WIREMOCK + "/mappings", null, {
    priority: 0,
    request: { urlPath: urlPath },
    response: { status: status },
  });
}

function pause() {
  call("GET", "http://localhost:8095/e2e/pause");
}

function pushes(text) {
  const found = call("POST", WIREMOCK + "/requests/find", null, {
    method: "POST",
    urlPath: "/expo/--/api/v2/push/send",
  }).requests;
  const messages = [];
  found.forEach(function (request) {
    json(request.body).forEach(function (message) {
      if (message.body === text) {
        messages.push(message);
      }
    });
  });
  return messages;
}

function resetFaults() {
  call("POST", TOXIPROXY + "/reset");
  call("POST", WIREMOCK + "/mappings/reset");
}

output.api = {
  uid: uid,
  call: call,
  status: status,
  register: register,
  otp: otp,
  expireOtp: expireOtp,
  verify: verify,
  befriend: befriend,
  block: block,
  unfriend: unfriend,
  direct: direct,
  message: message,
  placeMessage: placeMessage,
  routeMessage: routeMessage,
  request: request,
  rename: rename,
  favorite: favorite,
  updateMe: updateMe,
  group: group,
  route: route,
  stop: stop,
  finish: finish,
  finishedRoute: finishedRoute,
  interests: interests,
  suggest: suggest,
  offline: offline,
  slow: slow,
  fail: fail,
  resetFaults: resetFaults,
  pause: pause,
  pushes: pushes,
  BACKEND: BACKEND,
};
