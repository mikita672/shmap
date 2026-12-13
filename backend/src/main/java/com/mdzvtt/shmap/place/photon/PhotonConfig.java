package com.mdzvtt.shmap.place.photon;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.support.RestClientHttpServiceGroupConfigurer;
import org.springframework.web.service.registry.ImportHttpServices;

@Configuration
@EnableConfigurationProperties(PhotonProperties.class)
@ImportHttpServices(group = PhotonConfig.GROUP, types = PhotonApi.class)
public class PhotonConfig {
    static final String GROUP = "photon";

    @Bean
    public RestClientHttpServiceGroupConfigurer photonApiKey(PhotonProperties properties) {
        return groups -> groups.filterByName(GROUP)
                .forEachClient((group, client) -> client.defaultHeader("X-Api-Key", properties.apiKey()));
    }
}
