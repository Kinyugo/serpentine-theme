<?php

declare(strict_types=1);

namespace Linkcheck;

use DOMDocument;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;

/** Find the links in Markdown text and in the HTML inside it. */
final class Parse
{
    public const string LINK = '/\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/';

    /**
     * The target of every Markdown link to an http(s) URL.
     *
     * @return list<string>
     */
    public static function findLinks(string $text): array
    {
        preg_match_all(self::LINK, $text, $matches);
        return $matches[1];
    }

    /** @return list<string> */
    public static function htmlLinks(string $text): array
    {
        $page = new DOMDocument();
        @$page->loadHTML($text, LIBXML_NOERROR); // Markdown isn't valid HTML

        $links = [];
        foreach ($page->getElementsByTagName('a') as $anchor) {
            $href = $anchor->getAttribute('href');
            if (preg_match('/^https?:\/\//', $href)) {
                $links[] = $href;
            }
        }

        return $links;
    }

    /** @return list<string> every .md file under $root, sorted */
    public static function markdownFiles(string $root): array
    {
        $files = [];
        $walk = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root));

        foreach ($walk as $file) {
            if ($file->isFile() && $file->getExtension() === 'md') {
                $files[] = $file->getPathname();
            }
        }

        sort($files);
        return $files;
    }

    /**
     * The items in first-seen order, without repeats.
     *
     * @template T
     * @param list<T> $items
     * @return list<T>
     */
    public static function unique(array $items): array
    {
        return array_values(array_unique($items));
    }
}
