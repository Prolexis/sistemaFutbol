package com.liga.ms_encuentros.client;

import com.liga.ms_encuentros.dto.EquipoDTO;
import com.liga.ms_encuentros.exception.RecursoNoEncontradoException;
import com.liga.ms_encuentros.exception.ServicioNoDisponibleException;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Component
public class EquipoClient {

    private static final String MS_EQUIPOS_BASE_URL = "http://MS-EQUIPOS/api/equipos";

    private final RestClient restClient;

    public EquipoClient(RestClient.Builder loadBalancedRestClientBuilder) {
        this.restClient = loadBalancedRestClientBuilder.build();
    }

    public EquipoDTO obtenerEquipoPorId(Long id) {
        try {
            EquipoDTO equipo = restClient.get()
                    .uri(MS_EQUIPOS_BASE_URL + "/{id}", id)
                    .retrieve()
                    .body(EquipoDTO.class);

            if (equipo == null) {
                throw new RecursoNoEncontradoException("El equipo con ID " + id + " no existe en MS-EQUIPOS.");
            }
            return equipo;
        } catch (HttpClientErrorException.NotFound ex) {
            throw new RecursoNoEncontradoException("El equipo con ID " + id + " no existe en MS-EQUIPOS.");
        } catch (RestClientException | IllegalStateException ex) {
            throw new ServicioNoDisponibleException(
                    "No se pudo comunicar con MS-EQUIPOS para verificar el equipo con ID " + id + ".");
        }
    }

    public Map<Long, EquipoDTO> listarEquiposMap() {
        try {
            List<EquipoDTO> equipos = restClient.get()
                    .uri(MS_EQUIPOS_BASE_URL)
                    .retrieve()
                    .body(new ParameterizedTypeReference<List<EquipoDTO>>() {});

            if (equipos == null) {
                return Collections.emptyMap();
            }
            return equipos.stream()
                    .collect(Collectors.toMap(EquipoDTO::getId, Function.identity(), (a, b) -> a));
        } catch (RestClientException | IllegalStateException ex) {
            return Collections.emptyMap();
        }
    }
}
