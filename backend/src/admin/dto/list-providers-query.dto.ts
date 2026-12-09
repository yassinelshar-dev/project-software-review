import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto.js';
import { ProviderStatus } from '../../flights/catalogue.constants.js';

/** ACC-13 / ACC-15: provider lists for moderator assignment and provider management. */
export class ListProvidersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: ProviderStatus,
    description: 'Only active or only deactivated providers (ACC-15)',
  })
  @IsOptional()
  @IsEnum(ProviderStatus)
  status?: ProviderStatus;
}
