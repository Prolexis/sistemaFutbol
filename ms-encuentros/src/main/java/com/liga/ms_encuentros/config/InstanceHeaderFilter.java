package com.liga.ms_encuentros.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

@Component
public class InstanceHeaderFilter extends OncePerRequestFilter {

    @Value("${server.port:8083}")
    private String serverPort;

    @Value("${eureka.instance.instance-id:${spring.application.name:MS-ENCUENTROS}:${server.port:8083}}")
    private String instanceId;

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        response.setHeader("X-Instance-Port", serverPort);
        response.setHeader("X-Instance-Id", instanceId);
        filterChain.doFilter(request, response);
    }
}
