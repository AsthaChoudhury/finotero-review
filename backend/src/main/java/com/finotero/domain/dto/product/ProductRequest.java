package com.finotero.domain.dto.product;

import jakarta.validation.constraints.NotBlank;

public record ProductRequest(
        @NotBlank(message = "Product code is required") String code,
        @NotBlank(message = "Product name is required") String name,
        Boolean isActive) {
}
