package com.liga.ms_estadisticas.dto;

import java.time.LocalDate;

public class EncuentroDTO {

    private Long id;
    private EquipoDTO equipoLocal;
    private EquipoDTO equipoVisitante;
    private Integer golesLocal;
    private Integer golesVisitante;
    private LocalDate fecha;
    private String estado;

    public EncuentroDTO() {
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

    public String getEstado() {
        return estado;
    }

    public void setEstado(String estado) {
        this.estado = estado;
    }
}
