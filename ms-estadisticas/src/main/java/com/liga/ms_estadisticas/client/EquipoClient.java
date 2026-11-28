package com.liga.ms_estadisticas.client;

import com.liga.ms_estadisticas.dto.EquipoDTO;
import com.liga.ms_estadisticas.exception.RecursoNoEncontradoException;
import com.liga.ms_estadisticas.exception.ServicioNoDisponibleException;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.Collections;
import java.util.List;

@Component
public class EquipoClient {

    private static final String MS_EQUIPOS_BASE_URL = "http://MS-EQUIPOS/api/equipos";

    private final RestClient restClient;

    public EquipoClient(RestClient.Builder loadBalancedRestClientBuilder) {
        this.restClient = loadBalancedRestClientBuilder.build();
    }

    public List<EquipoDTO> listarEquipos() {
        try {
            List<EquipoDTO> equipos = restClient.get()
                    .uri(MS_EQUIPOS_BASE_URL)
                    .retrieve()
                    .body(new ParameterizedTypeReference<List<EquipoDTO>>() {});
            return equipos != null ? equipos : Collections.emptyList();
        } catch (RestClientException | IllegalStateException ex) {
            throw new ServicioNoDisponibleException("No se pudo comunicar con MS-EQUIPOS para obtener los equipos.");
        }
    }

    public EquipoDTO obtenerEquipoPorId(Long id) {
        try {
            EquipoDTO equipo = restClient.get()
                    .uri(MS_EQUIPOS_BASE_URL + "/{id}", id)
                    .retrieve()
                    .body(EquipoDTO.class);

            if (equipo == null) {
                throw new RecursoNoEncontradoException("Equipo no encontrado con ID: " + id);
            }
            return equipo;
        } catch (HttpClientErrorException.NotFound ex) {
            throw new RecursoNoEncontradoException("Equipo no encontrado con ID: " + id);
        } catch (RestClientException | IllegalStateException ex) {
            throw new ServicioNoDisponibleException("No se pudo comunicar con MS-EQUIPOS para obtener el equipo con ID: " + id);
        }
    }
}
