import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ScreenplayFormat } from "@prisma/client";
import { IsEnum, IsOptional, IsString, MinLength } from "class-validator";

export class CreateScreenplayDto {
  @ApiProperty() @IsString() @MinLength(1) title!: string;
  @ApiPropertyOptional({ enum: ScreenplayFormat })
  @IsOptional()
  @IsEnum(ScreenplayFormat)
  format?: ScreenplayFormat;
  @ApiProperty() @IsString() rawText!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() sourceUrl?: string;
}
