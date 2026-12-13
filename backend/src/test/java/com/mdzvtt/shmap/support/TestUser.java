package com.mdzvtt.shmap.support;

public record TestUser(
        Integer id,
        String username,
        String email,
        String password,
        String firstName,
        String lastName,
        String accessToken,
        String refreshToken) {

    public TestUser withTokens(String accessToken, String refreshToken) {
        return new TestUser(id, username, email, password, firstName, lastName, accessToken, refreshToken);
    }

    public TestUser withEmail(String email) {
        return new TestUser(id, username, email, password, firstName, lastName, accessToken, refreshToken);
    }

    public TestUser withPassword(String password) {
        return new TestUser(id, username, email, password, firstName, lastName, accessToken, refreshToken);
    }
}
