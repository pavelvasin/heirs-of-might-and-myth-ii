/***************************************************************************
 *   fheroes2: https://github.com/ihhub/fheroes2                           *
 *   Copyright (C) 2020 - 2026                                             *
 *                                                                         *
 *   This program is free software; you can redistribute it and/or modify  *
 *   it under the terms of the GNU General Public License as published by  *
 *   the Free Software Foundation; either version 2 of the License, or     *
 *   (at your option) any later version.                                   *
 *                                                                         *
 *   This program is distributed in the hope that it will be useful,       *
 *   but WITHOUT ANY WARRANTY; without even the implied warranty of        *
 *   MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the         *
 *   GNU General Public License for more details.                          *
 *                                                                         *
 *   You should have received a copy of the GNU General Public License     *
 *   along with this program; if not, write to the                         *
 *   Free Software Foundation, Inc.,                                       *
 *   59 Temple Place - Suite 330, Boston, MA  02111-1307, USA.             *
 ***************************************************************************/

#include "game_video.h"

#include <algorithm>
#include <array>
#include <cassert>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <memory>
#include <ostream>
#include <utility>
#include <vector>

#include "audio.h"
#include "cursor.h"
#include "dir.h"
#include "game_delays.h"
#include "game_video_type.h"
#include "image_palette.h"
#include "localevent.h"
#include "logging.h"
#include "math_tools.h"
#include "screen.h"
#include "settings.h"
#include "smk_decoder.h"
#include "system.h"
#include "ui_heirs.h"
#include "ui_text.h"
#include "ui_tool.h"

namespace
{
    // Anim2 directory is used in Russian Buka version of the game.
    std::array<std::string, 4> videoDir = { "anim", "anim2", System::concatPath( "heroes2", "anim" ), "data" };

    void playAudio( const std::vector<std::vector<uint8_t>> & audioChannels )
    {
        for ( const std::vector<uint8_t> & audio : audioChannels ) {
            if ( !audio.empty() ) {
                Mixer::Play( audio.data(), static_cast<uint32_t>( audio.size() ), false );
            }
        }
    }

    // Catch the light on a few warm highlights without moving or stretching the illustration.
    // The clock spans video loops. Each pass starts from freshly copied pixels, before subtitles.
    void glint( fheroes2::Image & screen, const fheroes2::Rect & area, const std::vector<uint8_t> & palette, const uint32_t ms )
    {
        if ( area.width < 320 || area.height < 200 || area.x < 0 || area.y < 0 || area.x + area.width > screen.width()
             || area.y + area.height > screen.height() || palette.size() != 768 ) {
            return;
        }
        const auto brighten = [&palette]( uint8_t & pixel, const int intensity ) {
            const uint8_t * rgb = palette.data() + 3 * pixel;
            const auto channel = [intensity]( const int value, const int target ) {
                return static_cast<uint8_t>( value + std::max( 0, target - value ) * intensity / 700 );
            };
            pixel = fheroes2::GetColorId( channel( rgb[0], 252 ), channel( rgb[1], 248 ), channel( rgb[2], 219 ) );
        };
        uint32_t seed = 8612;
        for ( int i = 0; i < 192; ++i ) {
            seed = seed * 1664525U + 1013904223U;
            const int phase = static_cast<int>( ( ms + seed ) % 5300 );
            if ( phase >= 1400 ) {
                continue;
            }
            const int x = area.x + 2 + static_cast<int>( ( seed >> 16 ) % ( area.width - 4 ) );
            const int y = area.y + 2 + static_cast<int>( ( seed & 65535 ) % ( area.height - 4 ) );
            uint8_t * center = screen.image() + y * screen.width() + x;
            const uint8_t * source = palette.data() + *center * 3;
            if ( source[0] < 176 || source[1] < 126 || source[0] < source[2] + 28 ) {
                continue;
            }
            const int light = 700 - std::abs( phase - 700 );
            brighten( *center, light );
            if ( light > 210 ) {
                const int radius = ( light - 210 ) / 2;
                brighten( center[-1], radius );
                brighten( center[1], radius );
                brighten( center[-screen.width()], radius );
                brighten( center[screen.width()], radius );
            }
        }
    }

    // Internal video state structure during playback.
    struct VideoState final
    {
        Video::VideoControl control{ Video::VideoControl::PLAY_NONE };
        fheroes2::Rect area;
        int32_t delayBetweenFramesInMs{ 0 };
        int32_t nextFrameInMs{ 0 };
    };
}

namespace Video
{
    bool getVideoFilePath( const std::string & fileName, std::string & path )
    {
        Heirs::requestMovie( fileName.c_str() );

        for ( const std::string & rootDir : Settings::GetRootDirs() ) {
            for ( size_t dirIdx = 0; dirIdx < videoDir.size(); ++dirIdx ) {
                const std::string fullDirPath = System::concatPath( rootDir, videoDir[dirIdx] );

                if ( System::IsDirectory( fullDirPath ) ) {
                    ListFiles videoFiles;
                    videoFiles.FindFileInDir( fullDirPath, fileName );
                    if ( videoFiles.empty() ) {
                        continue;
                    }

                    std::swap( videoFiles.front(), path );

                    if ( dirIdx > 0 ) {
                        // Put the current directory at the first place to increase cache hit chance.
                        std::swap( videoDir[0], videoDir[dirIdx] );
                    }

                    return true;
                }
            }
        }

        return false;
    }

    bool ShowVideo( const std::vector<VideoInfo> & infos, const std::vector<Subtitle> & subtitles /* = {} */, const bool fadeColorsOnEnd /* = false */ )
    {
        if ( infos.empty() ) {
            // What it is expected from an empty video?
            return false;
        }

        // Stop any cycling animation.
        fheroes2::ScreenPaletteRestorer screenRestorer;

        // Do not allow users to close the application because of changed palette.
        const fheroes2::ApplicationClosureRestorer closureRestorer;

        std::vector<std::pair<VideoState, std::unique_ptr<SMKVideoSequence>>> sequences;
        // Minimal delay for playback in milliseconds.
        // The framerate of each video is reasonably low so let's put 1 FPS as a start point.
        int32_t minDelayInMs = 1000;

        fheroes2::Rect videoRoi;

        for ( const auto & info : infos ) {
            if ( info.fileName.empty() ) {
                // What do you expect from an empty entry?
                DEBUG_LOG( DBG_GAME, DBG_INFO, "An empty file entry has been provided." )
                return false;
            }

            if ( info.control == VideoControl::PLAY_NONE ) {
                // This entry has no action.
                DEBUG_LOG( DBG_GAME, DBG_INFO, info.fileName << " entry has no action." )
                return false;
            }

            std::string videoPath;
            if ( !getVideoFilePath( info.fileName, videoPath ) ) {
                // File doesn't exist, so no need to even try to load it.
                DEBUG_LOG( DBG_GAME, DBG_INFO, info.fileName << " video file does not exist." )
                return false;
            }
            auto video = std::make_unique<SMKVideoSequence>( videoPath );
            if ( video->frameCount() < 1 ) {
                // The file is corrupted.
                DEBUG_LOG( DBG_GAME, DBG_INFO, info.fileName << " video file has no frames." )
                return false;
            }
            const int32_t delay = static_cast<int32_t>( std::lround( video->microsecondsPerFrame() / 1000 ) );
            minDelayInMs = std::min( minDelayInMs, delay );

            const fheroes2::Rect frameRoi{ info.offset.x, info.offset.y, video->width(), video->height() };
            const VideoState state{ info.control, frameRoi, delay, delay };

            if ( videoRoi == fheroes2::Rect{} ) {
                videoRoi = frameRoi;
            }
            else {
                videoRoi = fheroes2::getBoundaryRect( videoRoi, frameRoi );
            }

            sequences.emplace_back( state, std::move( video ) );
        }

        // Narration tracks also carry a small facial animation for the old composition.
        // Keep its timing and audio but don't paste a rectangle over the new full scene.
        const bool hasIllustration = std::any_of( sequences.begin(), sequences.end(), []( const auto & sequence ) {
            return sequence.second->isIllustratedReel() && sequence.second->width() >= 320 && ( sequence.first.control & VideoControl::PLAY_VIDEO );
        } );
        if ( hasIllustration ) {
            for ( auto & [state, video] : sequences ) {
                if ( video->isIllustratedReel() && video->width() < 100 && state.control == VideoControl::PLAY_CUTSCENE ) {
                    state.control = VideoControl::PLAY_AUDIO;
                }
            }
        }

        // Center the video in the middle of the application.
        fheroes2::Display & display = fheroes2::Display::instance();
        const fheroes2::Point videoOffset{ ( display.width() - videoRoi.width ) / 2, ( display.height() - videoRoi.height ) / 2 };
        videoRoi = { videoOffset.x + videoRoi.x, videoOffset.y + videoRoi.y, videoRoi.width, videoRoi.height };

        for ( auto & [state, video] : sequences ) {
            state.area.x += videoOffset.x;
            state.area.y += videoOffset.y;
        }

        // TODO: if we need to play multiple videos with different framerate then we are going to slow down some of them
        //       due to invalid refresh time which is now set to the lowest value.
        //       We need to use a set of custom delays.

        // Hide mouse cursor.
        const CursorRestorer cursorRestorer( false );

        std::vector<uint8_t> currPalette;
        std::vector<uint8_t> prevPalette;

        // Render the first frame.
        //
        // Every video has its own palette and there is no guarantee that color number 0 would correspond to a fully black pixel.
        // To avoid this problem we read video palette first and use the color closest to black to fill display.
        bool hasDisplayFilled{ false };

        for ( auto & [state, video] : sequences ) {
            video->resetFrame();

            if ( state.control & VideoControl::PLAY_VIDEO ) {
                if ( !hasDisplayFilled ) {
                    prevPalette = video->getCurrentPalette();

                    assert( prevPalette.size() == ( fheroes2::paletteSize * 3 ) );

                    // Run through all colors to find the best matching one.
                    const uint8_t * palValue = prevPalette.data();

                    int bestColorValue{ 255 * 255 * 3 };
                    size_t bestColorId{ 0 };

                    for ( size_t i = 0; i < 256; ++i, ++palValue ) {
                        int value = ( *palValue ) * ( *palValue );
                        ++palValue;
                        value += ( *palValue ) * ( *palValue );
                        ++palValue;
                        value += ( *palValue ) * ( *palValue );

                        if ( bestColorValue < value ) {
                            bestColorValue = value;
                            bestColorId = i;
                        }
                    }

                    display.fill( static_cast<uint8_t>( bestColorId ) );
                    hasDisplayFilled = true;
                }

                video->getNextFrame( display, state.area.x, state.area.y, state.area.width, state.area.height, prevPalette );
                screenRestorer.changePalette( prevPalette.data() );
            }
            else {
                video->skipFrame();
            }

            state.nextFrameInMs -= minDelayInMs;
        }

        if ( !hasDisplayFilled ) {
            display.fill( 0 );
        }

        display.updateNextRenderRoi( { 0, 0, display.width(), display.height() } );

        // Render subtitles on the first frame.
        for ( const Subtitle & subtitle : subtitles ) {
            if ( subtitle.needRender( 0 ) ) {
                subtitle.render( display, videoRoi );
            }
        }

        LocalEvent & le = LocalEvent::Get();

        Game::passCustomAnimationDelay( minDelayInMs );
        // Make sure that the first run is passed immediately.
        assert( !Game::isCustomDelayNeeded( minDelayInMs ) );

        // Play audio just before rendering the frame. This is important to minimize synchronization issues between audio and video.
        if ( Audio::isValid() ) {
            for ( const auto & [state, video] : sequences ) {
                if ( state.control & VideoControl::PLAY_AUDIO ) {
                    playAudio( video->getAudioChannels() );
                }
            }
        }

        bool endVideo = false;
        int32_t timePassed = 0;
        while ( le.HandleEvents( Game::isCustomDelayNeeded( minDelayInMs ) ) ) {
            if ( le.isAnyKeyPressed() || le.MouseClickLeft() || le.MouseClickMiddle() || le.MouseClickRight() ) {
                Mixer::Stop();
                break;
            }

            if ( Game::validateCustomAnimationDelay( minDelayInMs ) ) {
                // Render the prepared frame.
                display.render( videoRoi );

                for ( auto & [state, video] : sequences ) {
                    if ( video->getCurrentFrameId() < video->frameCount() ) {
                        if ( video->getCurrentFrameId() + 1 == video->frameCount() ) {
                            // This is the last frame in the video sequence.
                            if ( state.control & VideoControl::PLAY_LOOP ) {
                                // Since the video is in a loop, we need to restart its video and audio.
                                video->resetFrame();

                                if ( Audio::isValid() && ( state.control & VideoControl::PLAY_AUDIO ) ) {
                                    playAudio( video->getAudioChannels() );
                                }
                            }
                            else {
                                // Play last frame as long as possible.
                                if ( minDelayInMs > state.nextFrameInMs ) {
                                    endVideo = true;
                                }
                            }
                        }

                        // Prepare the next frame for render.
                        if ( state.nextFrameInMs <= minDelayInMs ) {
                            if ( state.control & VideoControl::PLAY_VIDEO ) {
                                video->getNextFrame( display, state.area.x, state.area.y, state.area.width, state.area.height, currPalette );
                            }
                            else {
                                video->skipFrame();
                            }
                            state.nextFrameInMs = state.delayBetweenFramesInMs;
                        }
                        else {
                            if ( state.control & VideoControl::PLAY_VIDEO ) {
                                video->getCurrentFrame( display, state.area.x, state.area.y, state.area.width, state.area.height, currPalette );
                            }
                            state.nextFrameInMs -= minDelayInMs;
                        }

                        if ( ( state.control & VideoControl::PLAY_VIDEO ) && prevPalette != currPalette ) {
                            screenRestorer.changePalette( currPalette.data() );
                            std::swap( currPalette, prevPalette );
                        }
                    }
                    else if ( !( state.control & VideoControl::PLAY_WAIT ) ) {
                        endVideo = true;
                    }
                }

                timePassed += minDelayInMs;
                if ( hasIllustration ) {
                    glint( display, videoRoi, prevPalette, timePassed );
                }
                // Render subtitles on the prepared frame.
                for ( const Subtitle & subtitle : subtitles ) {
                    if ( subtitle.needRender( timePassed ) ) {
                        subtitle.render( display, videoRoi );
                    }
                }
            }

            if ( endVideo ) {
                break;
            }
        }

        if ( fadeColorsOnEnd ) {
            // Do color fade for 1 second with 15 FPS.
            fheroes2::colorFade( currPalette, videoRoi, 1000, 15.0 );
        }
        else {
            display.fill( 0 );
        }
        display.updateNextRenderRoi( { 0, 0, display.width(), display.height() } );

        return true;
    }

    Subtitle::Subtitle( const fheroes2::TextBase & subtitleText, const uint32_t startTimeMS, const uint32_t durationMS,
                        const fheroes2::Point & position /* = { -1, -1 } */, const int32_t maxWidth /* = fheroes2::Display::DEFAULT_WIDTH */ )
        : _position( position )
        , _startTimeMS( startTimeMS )
    {
        assert( maxWidth > 0 );
        const int32_t textWidth = subtitleText.width( maxWidth );

        // We add extra 1 to have space for contour.
        _subtitleImage.resize( textWidth + 1, subtitleText.height( textWidth ) + 1 );

        // Draw text and remove all shadow data if it could not be properly applied to video palette.
        // We use the black color with id = 36 so no shadow will be applied to it.
        const uint8_t blackColor = 36;
        _subtitleImage.fill( blackColor );

        // At the left and bottom there is space for contour left by original font shadows, we leave 1 extra pixel from the right and top.
        subtitleText.draw( 0, 1, textWidth, _subtitleImage );
        fheroes2::ReplaceColorIdByTransformId( _subtitleImage, blackColor, 1 );
        // Add black contour to the text.
        fheroes2::Blit( fheroes2::CreateContour( _subtitleImage, blackColor ), _subtitleImage );

        // This is made to avoid overflow when calculating the end frame.
        _endTimeMS = _startTimeMS + std::min( durationMS, UINT32_MAX - _startTimeMS );

        // If position has negative value: position subtitles at the bottom center by using default screen size (it is currently equal to video size).
        if ( ( _position.x < 0 ) || ( _position.y < 0 ) ) {
            _position.x = ( fheroes2::Display::DEFAULT_WIDTH - _subtitleImage.width() ) / 2;
            _position.y = fheroes2::Display::DEFAULT_HEIGHT - _subtitleImage.height();
        }
        else {
            _position.x -= _subtitleImage.width() / 2;
        }
    }
}
