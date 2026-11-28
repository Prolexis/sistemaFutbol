-- =====================================================================
-- MICROSERVICIO MS-EQUIPOS - SCRIPT DDL Y DML
-- Base de Datos: bd_equipos (MySQL 8.0+ / MariaDB 10.4+)
-- =====================================================================

CREATE DATABASE IF NOT EXISTS bd_equipos
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE bd_equipos;

CREATE TABLE IF NOT EXISTS equipos (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL UNIQUE,
    ciudad VARCHAR(100) NOT NULL,
    estadio VARCHAR(150),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Datos iniciales del campeonato (si la tabla está vacía)
INSERT IGNORE INTO equipos (id, nombre, ciudad, estadio) VALUES
(1, 'Universitario de Deportes', 'Lima', 'Estadio Monumental U'),
(2, 'Alianza Lima', 'Lima', 'Estadio Alejandro Villanueva'),
(3, 'Sporting Cristal', 'Lima', 'Estadio Alberto Gallardo'),
(4, 'FBC Melgar', 'Arequipa', 'Estadio Monumental de la UNSA'),
(5, 'Cienciano', 'Cusco', 'Estadio Garcilaso de la Vega'),
(6, 'Universidad César Vallejo', 'Trujillo', 'Estadio Mansiche');

SELECT * FROM equipos;
