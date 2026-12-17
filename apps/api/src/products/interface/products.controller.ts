import { applyDecorators, Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../../shared/error-response.dto.js';
import { respond } from '../../shared/to-http-exception.js';
import { GetProduct } from '../application/get-product.js';
import { GetProductStock } from '../application/get-product-stock.js';
import { ListProducts } from '../application/list-products.js';
import { ProductDto, ProductStockDto } from './product.dto.js';

const ApiUnavailable = () =>
  ApiServiceUnavailableResponse({ type: ErrorResponseDto, description: 'Catalog unavailable' });

const ApiProductId = () =>
  applyDecorators(
    ApiParam({ name: 'id', format: 'uuid' }),
    ApiBadRequestResponse({ type: ErrorResponseDto, description: 'The id is not a UUID v4' }),
    ApiNotFoundResponse({ type: ErrorResponseDto, description: 'No product has this id' }),
    ApiUnavailable(),
  );

const productId = new ParseUUIDPipe({ version: '4' });

@ApiTags('products')
@Controller({ path: 'products', version: '1' })
export class ProductsController {
  constructor(
    private readonly listProducts: ListProducts,
    private readonly getProduct: GetProduct,
    private readonly getProductStock: GetProductStock,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List the catalog, in display order' })
  @ApiOkResponse({ type: [ProductDto] })
  @ApiUnavailable()
  list() {
    return respond(this.listProducts.execute());
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one product' })
  @ApiOkResponse({ type: ProductDto })
  @ApiProductId()
  get(@Param('id', productId) id: string) {
    return respond(this.getProduct.execute(id));
  }

  @Get(':id/stock')
  @ApiOperation({ summary: "Get a product's available stock" })
  @ApiOkResponse({ type: ProductStockDto })
  @ApiProductId()
  stock(@Param('id', productId) id: string) {
    return respond(this.getProductStock.execute(id));
  }
}
