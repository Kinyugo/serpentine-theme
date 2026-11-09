<?php

declare(strict_types=1);

namespace Linkcheck;

enum LinkStatus: string
{
    case Ok = 'ok';
    case Redirect = 'redirect';
    case Broken = 'broken';
    case Error = 'error';

    public static function classify(int $code): self
    {
        return match (true) {
            $code < 300 => self::Ok,
            $code < 400 => self::Redirect,
            default => self::Broken,
        };
    }
}
