package com.mdzvtt.shmap.support;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import okhttp3.Interceptor;
import okhttp3.MediaType;
import okhttp3.Protocol;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;

/**
 * Stands in for https://oauth2.googleapis.com/tokeninfo. GoogleAuthService calls Google through the OkHttpClient
 * bean, so tests swap that bean for one with this interceptor and register the payload each ID token should get.
 * Unknown tokens get the 400 Google returns for an invalid token. No request leaves the machine.
 */
public class FakeGoogleTokenInfo implements Interceptor {
    private static final MediaType JSON = MediaType.get("application/json");

    private final Map<String, Answer> answers = new ConcurrentHashMap<>();
    private final Map<String, Integer> calls = new ConcurrentHashMap<>();

    public record Answer(int status, String body) {
    }

    public void validToken(String idToken, String payloadJson) {
        answers.put(idToken, new Answer(200, payloadJson));
    }

    public void answer(String idToken, int status, String body) {
        answers.put(idToken, new Answer(status, body));
    }

    public int callsFor(String idToken) {
        return calls.getOrDefault(idToken, 0);
    }

    @Override
    public Response intercept(Chain chain) throws IOException {
        Request request = chain.request();
        if (!"oauth2.googleapis.com".equals(request.url().host())) {
            throw new IOException("Tests must not call " + request.url().host());
        }
        String idToken = request.url().queryParameter("id_token");
        calls.merge(String.valueOf(idToken), 1, Integer::sum);
        Answer answer = answers.getOrDefault(String.valueOf(idToken),
                new Answer(400, "{\"error\":\"invalid_token\",\"error_description\":\"Invalid Value\"}"));
        return new Response.Builder()
                .request(request)
                .protocol(Protocol.HTTP_1_1)
                .code(answer.status())
                .message(answer.status() == 200 ? "OK" : "Error")
                .body(ResponseBody.create(answer.body(), JSON))
                .build();
    }
}
