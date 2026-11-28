package com.liga.ms_estadisticas.client;

import com.liga.ms_estadisticas.dto.EncuentroDTO;
import com.liga.ms_estadisticas.exception.ServicioNoDisponibleException;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.Collections;
import java.util.List;

@Component
public class EncuentroClient {

    private static final String MS_ENCUENTROS_BASE_URL = "http://MS-ENCUENTROS/api/encuentros";

    private final RestClient restClient;

    public EncuentroClient(RestClient.Builder loadBalancedRestClientBuilder) {
        this.restClient = loadBalancedRestClientBuilder.build();
    }

    public List<EncuentroDTO> listarEncuentros() {
        try {
            List<EncuentroDTO> encuentros = restClient.get()
                    .uri(MS_ENCUENTROS_BASE_URL)
                    .retrieve()
                    .body(new ParameterizedTypeReference<List<EncuentroDTO>>() {});
            return encuentros != null ? encuentros : Collections.emptyList();
        } catch (RestClientException | IllegalStateException ex) {
            throw new ServicioNoDisponibleException("No se pudo comunicar con MS-ENCUENTROS para obtener los encuentros.");
        }
    }
}
