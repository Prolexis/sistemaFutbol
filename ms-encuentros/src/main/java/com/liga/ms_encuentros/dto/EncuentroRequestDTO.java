package com.liga.ms_encuentros.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

public class EncuentroRequestDTO {

    @NotNull(message = "El equipo local es obligatorio.")
    private Long equipoLocalId;

    @NotNull(message = "El equipo visitante es obligatorio.")
    private Long equipoVisitanteId;

    @NotNull(message = "Los goles del equipo local son obligatorios.")
    @Min(value = 0, message = "Los goles del equipo local deben ser mayores o iguales a 0.")
    private Integer golesLocal;

    @NotNull(message = "Los goles del equipo visitante son obligatorios.")
    @Min(value = 0, message = "Los goles del equipo visitante deben ser mayores o iguales a 0.")
    private Integer golesVisitante;

    @NotNull(message = "La fecha del encuentro es obligatoria.")
    private LocalDate fecha;

    private String hora;
    private Integer jornada;
    private String estadio;
    private String arbitro;
    private String estado;

    private Integer tarjetasAmarillasLocal;
    private Integer tarjetasAmarillasVisitante;
    private Integer tarjetasRojasLocal;
    private Integer tarjetasRojasVisitante;

    private Integer tirosLocal;
    private Integer tirosVisitante;
    private Integer posesionLocal;
    private Integer posesionVisitante;

    public EncuentroRequestDTO() {
    }

    public Long getEquipoLocalId() {
        return equipoLocalId;
    }

    public void setEquipoLocalId(Long equipoLocalId) {
        this.equipoLocalId = equipoLocalId;
    }

    public Long getEquipoVisitanteId() {
        return equipoVisitanteId;
    }

    public void setEquipoVisitanteId(Long equipoVisitanteId) {
        this.equipoVisitanteId = equipoVisitanteId;
    }

    public Integer getGolesLocal() {
        return golesLocal;
    }

    public void setGolesLocal(Integer golesLocal) {
        this.golesLocal = golesLocal;
    }

    public Integer getGolesVisitante() {
        return golesVisitante;
    }

    public void setGolesVisitante(Integer golesVisitante) {
        this.golesVisitante = golesVisitante;
    }

    public LocalDate getFecha() {
        return fecha;
    }

    public void setFecha(LocalDate fecha) {
        this.fecha = fecha;
    }

    public String getHora() {
        return hora;
    }

    public void setHora(String hora) {
        this.hora = hora;
    }

    public Integer getJornada() {
        return jornada;
    }

    public void setJornada(Integer jornada) {
        this.jornada = jornada;
    }

    public String getEstadio() {
        return estadio;
    }

    public void setEstadio(String estadio) {
        this.estadio = estadio;
    }

    public String getArbitro() {
        return arbitro;
    }

    public void setArbitro(String arbitro) {
        this.arbitro = arbitro;
    }

    public String getEstado() {
        return estado;
    }

    public void setEstado(String estado) {
        this.estado = estado;
    }

    public Integer getTarjetasAmarillasLocal() {
        return tarjetasAmarillasLocal;
    }

    public void setTarjetasAmarillasLocal(Integer tarjetasAmarillasLocal) {
        this.tarjetasAmarillasLocal = tarjetasAmarillasLocal;
    }

    public Integer getTarjetasAmarillasVisitante() {
        return tarjetasAmarillasVisitante;
    }

    public void setTarjetasAmarillasVisitante(Integer tarjetasAmarillasVisitante) {
        this.tarjetasAmarillasVisitante = tarjetasAmarillasVisitante;
    }

    public Integer getTarjetasRojasLocal() {
        return tarjetasRojasLocal;
    }

    public void setTarjetasRojasLocal(Integer tarjetasRojasLocal) {
        this.tarjetasRojasLocal = tarjetasRojasLocal;
    }

    public Integer getTarjetasRojasVisitante() {
        return tarjetasRojasVisitante;
    }

    public void setTarjetasRojasVisitante(Integer tarjetasRojasVisitante) {
        this.tarjetasRojasVisitante = tarjetasRojasVisitante;
    }

    public Integer getTirosLocal() {
        return tirosLocal;
    }

    public void setTirosLocal(Integer tirosLocal) {
        this.tirosLocal = tirosLocal;
    }

    public Integer getTirosVisitante() {
        return tirosVisitante;
    }

    public void setTirosVisitante(Integer tirosVisitante) {
        this.tirosVisitante = tirosVisitante;
    }

    public Integer getPosesionLocal() {
        return posesionLocal;
    }

    public void setPosesionLocal(Integer posesionLocal) {
        this.posesionLocal = posesionLocal;
    }

    public Integer getPosesionVisitante() {
        return posesionVisitante;
    }

    public void setPosesionVisitante(Integer posesionVisitante) {
        this.posesionVisitante = posesionVisitante;
    }
}
