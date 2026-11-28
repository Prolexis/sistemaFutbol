package com.liga.ms_encuentros.entity;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "encuentros")
public class Encuentro {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "equipo_local_id", nullable = false)
    private Long equipoLocalId;

    @Column(name = "equipo_visitante_id", nullable = false)
    private Long equipoVisitanteId;

    @Column(name = "goles_local", nullable = false)
    private Integer golesLocal;

    @Column(name = "goles_visitante", nullable = false)
    private Integer golesVisitante;

    @Column(nullable = false)
    private LocalDate fecha;

    @Column(length = 10)
    private String hora;

    @Column
    private Integer jornada;

    @Column(length = 150)
    private String estadio;

    @Column(length = 100)
    private String arbitro;

    @Column(length = 30)
    private String estado;

    @Column(name = "tarjetas_amarillas_local")
    private Integer tarjetasAmarillasLocal;

    @Column(name = "tarjetas_amarillas_visitante")
    private Integer tarjetasAmarillasVisitante;

    @Column(name = "tarjetas_rojas_local")
    private Integer tarjetasRojasLocal;

    @Column(name = "tarjetas_rojas_visitante")
    private Integer tarjetasRojasVisitante;

    @Column(name = "tiros_local")
    private Integer tirosLocal;

    @Column(name = "tiros_visitante")
    private Integer tirosVisitante;

    @Column(name = "posesion_local")
    private Integer posesionLocal;

    @Column(name = "posesion_visitante")
    private Integer posesionVisitante;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    public Encuentro() {
    }

    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = LocalDateTime.now();
        }
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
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

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }
}
