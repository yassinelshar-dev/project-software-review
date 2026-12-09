import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto.js';
import { AirportResponseDto } from '../../airports/dto/airport.dto.js';
import { FlightStatus } from '../catalogue.constants.js';
import { Optional } from '../catalogue-validation.js';
import { CabinResponseDto, FlightResponseDto } from './flight.dto.js';

export class ManagedFlightsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: FlightStatus,
    description: 'Effective status at request time (FLT-30).',
  })
  @Optional()
  @IsEnum(FlightStatus)
  status?: FlightStatus;
}

export class ManagedFlightResponseDto extends FlightResponseDto {
  @ApiProperty({ type: AirportResponseDto, nullable: true })
  origin: AirportResponseDto | null;
  @ApiProperty({ type: AirportResponseDto, nullable: true })
  destination: AirportResponseDto | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Wall time in origin.timeZone (GEN-06); null if the reference airport is missing.',
  })
  departureLocal: string | null;
  @ApiProperty({ type: String, nullable: true }) arrivalLocal: string | null;
  @ApiProperty({
    description:
      'Stored provider currency; cabin prices are backend fares (PAY-04).',
  })
  currency: string;
  @ApiProperty({ type: [CabinResponseDto] }) cabins: CabinResponseDto[];
}
