import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { Public } from '../auth/public.decorator';
import { ReqUser, type TUser } from '../user/user.decorator';
import { FilesService } from './files.service';
import { storageConfig } from './files.config';

@Controller('files')
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  @Post()
  @UseInterceptors(FileInterceptor('file', storageConfig))
  upload(
    @UploadedFile() file: Express.Multer.File,
    @Body('type') type: string,
    @ReqUser() user: TUser,
  ) {
    if (!file) {
      throw new BadRequestException('Файл не передан');
    }

    if (!type) {
      throw new BadRequestException('Тип не передан');
    }

    return this.filesService.saveTempImage(user.id, file, type);
  }

  @Post('delete')
  deleteFile(@Body() data: { fileName?: string }, @ReqUser() user: TUser) {
    if (!data?.fileName) {
      throw new BadRequestException('file не передан');
    }

    this.filesService.deleteTempFile(user.id, data.fileName);

    return {
      message: `Файл ${data.fileName} успешно удален`,
    };
  }

  @Public()
  @Get('temp/:userId/:fileName')
  serveTempFile(
    @Param('userId') userId: string,
    @Param('fileName') fileName: string,
    @Query('exp') exp: string,
    @Query('sig') sig: string,
    @Res() res: Response,
  ) {
    if (!this.filesService.verifyTempUrl(userId, fileName, exp, sig)) {
      throw new NotFoundException('Файл не найден');
    }

    const filePath = this.filesService.getTempFilePath(userId, fileName);
    if (!filePath) {
      throw new NotFoundException('Файл не найден');
    }

    res.setHeader('Content-Type', this.filesService.getImageMimeType(fileName));
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(filePath);
  }
}
