package com.liga.ms_encuentros.dto;

import java.time.LocalDate;

public class EncuentroResponseDTO {

    private Long id;
    private EquipoDTO equipoLocal;
    private EquipoDTO equipoVisitante;
    private Integer golesLocal;
    private Integer golesVisitante;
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

    public EncuentroResponseDTO() {
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public EquipoDTO getEquipoLocal() {
        return equipoLocal;
    }

    public void setEquipoLocal(EquipoDTO equipoLocal) {
        this.equipoLocal = equipoLocal;
    }

    public EquipoDTO getEquipoVisitante() {
        return equipoVisitante;
    }

    public void setEquipoVisitante(EquipoDTO equipoVisitante) {
        this.equipoVisitante = equipoVisitante;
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
