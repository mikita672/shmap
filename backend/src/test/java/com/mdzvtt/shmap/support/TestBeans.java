package com.mdzvtt.shmap.support;

import okhttp3.OkHttpClient;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

@TestConfiguration(proxyBeanMethods = false)
public class TestBeans {

    @Bean
    FakeGoogleTokenInfo fakeGoogleTokenInfo() {
        return new FakeGoogleTokenInfo();
    }

    @Bean
    @Primary
    OkHttpClient testOkHttpClient(FakeGoogleTokenInfo fakeGoogleTokenInfo) {
        return new OkHttpClient.Builder().addInterceptor(fakeGoogleTokenInfo).build();
    }
}
