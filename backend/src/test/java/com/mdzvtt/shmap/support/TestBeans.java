package com.mdzvtt.shmap.support;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

import com.nimbusds.jose.jwk.source.JWKSource;
import com.nimbusds.jose.proc.SecurityContext;

@TestConfiguration(proxyBeanMethods = false)
public class TestBeans {

    @Bean
    FakeGoogleIdTokens fakeGoogleIdTokens() {
        return new FakeGoogleIdTokens();
    }

    @Bean
    @Primary
    JWKSource<SecurityContext> testGoogleJwkSource(FakeGoogleIdTokens fakeGoogleIdTokens) {
        return fakeGoogleIdTokens.publicKeys();
    }
}
