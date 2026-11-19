package com.finotero.domain.service;

import com.finotero.domain.dto.product.ProductRequest;
import com.finotero.domain.dto.product.ProductResponse;

import java.util.List;
import java.util.UUID;

public interface ProductService {
    List<ProductResponse> getAllProducts(UUID orgId);

    ProductResponse getProductById(UUID id, UUID orgId);

    ProductResponse createProduct(ProductRequest request, UUID orgId);

    ProductResponse updateProduct(UUID id, ProductRequest request, UUID orgId);

    void deactivateProduct(UUID id, UUID orgId);
}
