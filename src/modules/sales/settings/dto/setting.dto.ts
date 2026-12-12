import { IsDefined, IsNotEmpty, IsString } from 'class-validator';

export class UpdateSettingDto {
  @IsDefined({ message: 'value is required' })
  value: unknown;
}

export class CreateSettingDto extends UpdateSettingDto {
  @IsString({ message: 'key is required' })
  @IsNotEmpty({ message: 'key is required' })
  key: string;
}
