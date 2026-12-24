import { Controller, Get, Body, Patch, Query } from '@nestjs/common';
import { ReqUser, type TUser } from './user.decorator';
import { UserService } from './user.service';
import { UpdateUserDto } from './dto/update-user.dto';

@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}
  @Get()
  findOne(
    @ReqUser() user: TUser,
    @Query('tz_offset') tzOffset?: string,
  ) {
    return this.userService.findOne(user.telegramId, tzOffset);
  }

  @Patch()
  update(
    @ReqUser() user: TUser,
    @Body() updateUserDto: UpdateUserDto,
    @Query('tz_offset') tzOffset?: string,
  ) {
    return this.userService.update(user.id, updateUserDto, tzOffset);
  }
}
