package com.finotero.domain.service.impl;

import com.finotero.domain.dto.product.ProductRequest;
import com.finotero.domain.dto.product.ProductResponse;
import com.finotero.domain.entity.Organization;
import com.finotero.domain.entity.Product;
import com.finotero.domain.exception.ResourceNotFoundException;
import com.finotero.domain.repository.OrganizationRepository;
import com.finotero.domain.repository.ProductRepository;
import com.finotero.domain.service.ProductService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
public class ProductServiceImpl implements ProductService {

    private final ProductRepository productRepository;
    private final OrganizationRepository organizationRepository;

    public ProductServiceImpl(ProductRepository productRepository, OrganizationRepository organizationRepository) {
        this.productRepository = productRepository;
        this.organizationRepository = organizationRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public List<ProductResponse> getAllProducts(UUID orgId) {
        return productRepository.findAllByOrganizationId(orgId).stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public ProductResponse getProductById(UUID id, UUID orgId) {
        Product product = productRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Product", "id", id));
        return mapToResponse(product);
    }

    @Override
    @Transactional
    public ProductResponse createProduct(ProductRequest request, UUID orgId) {
        Organization organization = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization", "id", orgId));

        Product product = new Product();
        product.setOrganization(organization);
        mapRequestToEntity(request, product);

        Product saved = productRepository.save(product);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public ProductResponse updateProduct(UUID id, ProductRequest request, UUID orgId) {
        Product product = productRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Product", "id", id));

        mapRequestToEntity(request, product);

        Product updated = productRepository.save(product);
        return mapToResponse(updated);
    }

    @Override
    @Transactional
    public void deactivateProduct(UUID id, UUID orgId) {
        Product product = productRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Product", "id", id));
        product.setIsActive(false);
        productRepository.save(product);
    }

    private void mapRequestToEntity(ProductRequest request, Product product) {
        product.setCode(request.code());
        product.setName(request.name());
        product.setIsActive(request.isActive() != null ? request.isActive() : true);
    }

    private ProductResponse mapToResponse(Product product) {
        return new ProductResponse(
                product.getId(),
                product.getOrganization().getId(),
                product.getCode(),
                product.getName(),
                product.getIsActive(),
                product.getCreatedAt(),
                product.getUpdatedAt());
    }
}
