import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { ProjectStatus, ProjectType } from "@prisma/client";
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MinLength,
} from "class-validator";

export class CreateProjectDto {
  @ApiProperty() @IsString() @MinLength(2) title!: string;
  @ApiPropertyOptional({ enum: ProjectType })
  @IsOptional()
  @IsEnum(ProjectType)
  type?: ProjectType;
  @ApiPropertyOptional() @IsOptional() @IsString() logline?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() synopsis?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  genre?: string[];
  @ApiPropertyOptional() @IsOptional() @IsDateString() shootStart?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() shootEnd?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() budgetMinor?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() currency?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() visualStyleRef?: string;
}

export class UpdateProjectDto extends PartialType(CreateProjectDto) {
  @ApiPropertyOptional({ enum: ProjectStatus })
  @IsOptional()
  @IsEnum(ProjectStatus)
  status?: ProjectStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() posterUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() coverUrl?: string;
}
