/***************************************************************************
 *   fheroes2: https://github.com/ihhub/fheroes2                           *
 *   Copyright (C) 2020 - 2025                                             *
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

#include "smk_decoder.h"

#include <algorithm>
#include <array>
#include <cassert>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <ostream>
#include <utility>

#include "exception.h"
#include "image.h"
#include "logging.h"
#include "serialize.h"

namespace
{
    const size_t audioHeaderSize = 44;

    void verifyVideoFile( const std::string & filePath )
    {
        if ( filePath.empty() ) {
            // Why are you trying to even play a file from an empty path?
            assert( 0 );
            return;
        }

        // Verify that the file is valid. We use C-code on purpose since libsmacker library does the same.
        const std::unique_ptr<std::FILE, int ( * )( std::FILE * )> file( std::fopen( filePath.c_str(), "rb" ), []( std::FILE * f ) { return std::fclose( f ); } );
        if ( !file ) {
            return;
        }

        std::fseek( file.get(), 0, SEEK_END );
        const size_t fileSize = std::ftell( file.get() );

        // According to https://wiki.multimedia.cx/index.php/Smacker the minimum size of a file must be 56 bytes.
        if ( fileSize < 56 ) {
            throw fheroes2::InvalidDataResources( "Video file " + filePath + " is being corrupted. Make sure that you own an official version of the game." );
        }
    }
}

bool SMKVideoSequence::_readReel( const std::string & filePath )
{
    StreamFile file;
    if ( !file.open( filePath, "rb" ) || file.getLE32() != 0x31455248 ) { // HRE1
        return false;
    }
    // Consume malformed HRE1 files here: callers skip a sequence with zero frames.
    const auto reject = [&filePath]() {
        ERROR_LOG( "Invalid HRE1 sequence: " << filePath )
        return true;
    };
    const size_t fileSize = file.size();
    if ( fileSize < 28 + 768 || fileSize > 128 * 1024 * 1024 ) {
        return reject();
    }

    const uint32_t width = file.getLE32();
    const uint32_t height = file.getLE32();
    const uint32_t frames = file.getLE32();
    const uint32_t interval = file.getLE32();
    const uint32_t keyCount = file.getLE32();
    const uint32_t tracks = file.getLE32();
    if ( width == 0 || width > 4096 || height == 0 || height > 4096 || interval < 1000 || frames == 0 || keyCount == 0 || keyCount > frames
         || keyCount > 65536 || tracks > 7 ) {
        return reject();
    }

    const size_t pixels = width * height;
    if ( keyCount > ( fileSize - 28 - 768 ) / ( 4 + pixels ) ) {
        return reject();
    }
    std::vector<uint8_t> palette = file.getRaw( 768 );
    std::vector<Illustration> illustrations;
    illustrations.reserve( keyCount );
    uint32_t endFrame = 0;
    for ( uint32_t i = 0; i < keyCount; ++i ) {
        const uint32_t duration = file.getLE32();
        if ( duration == 0 || duration > frames - endFrame ) {
            return reject();
        }
        endFrame += duration;
        illustrations.push_back( { endFrame, file.getRaw( pixels ) } );
    }
    if ( file.fail() || endFrame != frames ) {
        return reject();
    }

    std::vector<std::vector<uint8_t>> audio;
    for ( uint32_t i = 0; i < tracks; ++i ) {
        const uint32_t length = file.getLE32();
        if ( file.fail() || length < audioHeaderSize || length > fileSize - file.tell() ) {
            return reject();
        }
        const auto & wav = audio.emplace_back( file.getRaw( length ) );
        if ( file.fail() || std::memcmp( wav.data(), "RIFF", 4 ) != 0 || std::memcmp( wav.data() + 8, "WAVEfmt ", 8 ) != 0 ) {
            return reject();
        }
    }
    if ( file.tell() != fileSize ) {
        return reject();
    }

    _width = static_cast<int32_t>( width );
    _height = static_cast<int32_t>( height );
    _microsecondsPerFrame = interval;
    _frameCount = frames;
    _audioChannel = std::move( audio );
    _illustrations = std::move( illustrations );
    _reelPalette = std::move( palette );
    return true;
}

SMKVideoSequence::SMKVideoSequence( const std::string & filePath )
{
    if ( _readReel( filePath ) ) {
        return;
    }
    verifyVideoFile( filePath );

    _videoFile.reset( smk_open_file( filePath.c_str(), SMK_MODE_MEMORY ) );
    if ( !_videoFile ) {
        return;
    }

    const uint8_t audioChannelCount = 7;

    uint8_t trackMask = 0;
    uint8_t channelsPerTrack[audioChannelCount] = { 0 };
    uint8_t audioBitDepth[audioChannelCount] = { 0 };
    unsigned long audioRate[audioChannelCount] = { 0 };
    std::array<std::vector<uint8_t>, audioChannelCount> soundBuffer;

    unsigned long width = 0;
    unsigned long height = 0;
    unsigned char scaledYMode = 1;

    if ( const signed char returnValue = smk_info_all( _videoFile.get(), nullptr, &_frameCount, &_microsecondsPerFrame ); returnValue < 0 ) {
        ERROR_LOG( "smk_info_all() failed with error code: " << static_cast<int>( returnValue ) )
    }

    if ( const signed char returnValue = smk_info_video( _videoFile.get(), &width, &height, &scaledYMode ); returnValue < 0 ) {
        ERROR_LOG( "smk_info_video() failed with error code: " << static_cast<int>( returnValue ) )
    }

    _heightScaleFactor = scaledYMode;

    if ( _heightScaleFactor < 1 ) {
        // This is some corrupted video file. Let's still proceed with it.
        _heightScaleFactor = 1;
    }
    else if ( _heightScaleFactor > 2 ) {
        // None of formats supports scaling more than 2.
        _heightScaleFactor = 2;
    }

    _width = static_cast<int32_t>( width );
    _height = static_cast<int32_t>( height ) * _heightScaleFactor;

    if ( const signed char returnValue = smk_info_audio( _videoFile.get(), &trackMask, channelsPerTrack, audioBitDepth, audioRate ); returnValue < 0 ) {
        ERROR_LOG( "smk_info_audio() failed with error code: " << static_cast<int>( returnValue ) )
    }

    if ( _microsecondsPerFrame < 1 ) {
        // Since the value is not set let's set a default value for 15 FPS.
        _microsecondsPerFrame = 1000000.0 / 15.0;
    }

    for ( uint8_t i = 0; i < audioChannelCount; ++i ) {
        if ( trackMask & ( 1 << i ) ) {
            if ( const signed char returnValue = smk_enable_audio( _videoFile.get(), i, 1 ); returnValue < 0 ) {
                ERROR_LOG( "smk_enable_audio() failed with error code: " << static_cast<int>( returnValue ) )
            }
        }
    }

    // Disable video reading.
    if ( const signed char returnValue = smk_enable_video( _videoFile.get(), 0 ); returnValue < 0 ) {
        ERROR_LOG( "smk_enable_video() failed with error code: " << static_cast<int>( returnValue ) )
    }

    if ( const signed char returnValue = smk_first( _videoFile.get() ); returnValue < 0 ) {
        ERROR_LOG( "smk_first() failed with error code: " << static_cast<int>( returnValue ) )
    }

    unsigned long currentFrame = 0;

    if ( const signed char returnValue = smk_info_all( _videoFile.get(), &currentFrame, nullptr, nullptr ); returnValue < 0 ) {
        ERROR_LOG( "smk_info_all() failed with error code: " << static_cast<int>( returnValue ) )
    }

    for ( uint8_t i = 0; i < audioChannelCount; ++i ) {
        if ( trackMask & ( 1 << i ) ) {
            const unsigned long length = smk_get_audio_size( _videoFile.get(), i );
            if ( length == 0 ) {
                continue;
            }

            if ( soundBuffer[i].empty() ) {
                soundBuffer[i].resize( audioHeaderSize );
            }

            const uint8_t * data = smk_get_audio( _videoFile.get(), i );
            soundBuffer[i].insert( soundBuffer[i].end(), data, data + length );
        }
    }

    for ( currentFrame = 1; currentFrame < _frameCount; ++currentFrame ) {
        if ( const signed char returnValue = smk_next( _videoFile.get() ); returnValue < 0 ) {
            ERROR_LOG( "smk_next() failed with error code: " << static_cast<int>( returnValue ) )
        }

        for ( uint8_t i = 0; i < audioChannelCount; ++i ) {
            if ( trackMask & ( 1 << i ) ) {
                const unsigned long length = smk_get_audio_size( _videoFile.get(), i );
                if ( length == 0 ) {
                    continue;
                }

                if ( soundBuffer[i].empty() ) {
                    soundBuffer[i].resize( audioHeaderSize );
                }

                const uint8_t * data = smk_get_audio( _videoFile.get(), i );
                soundBuffer[i].insert( soundBuffer[i].end(), data, data + length );
            }
        }
    }

    size_t channelCount = 0;
    for ( size_t i = 0; i < soundBuffer.size(); ++i ) {
        if ( !soundBuffer[i].empty() ) {
            ++channelCount;
        }
    }
    _audioChannel.resize( channelCount );

    channelCount = 0;

    // Compose the soundtrack
    for ( size_t i = 0; i < soundBuffer.size(); ++i ) {
        if ( !soundBuffer[i].empty() ) {
            std::vector<uint8_t> & wavData = _audioChannel[channelCount];
            std::swap( wavData, soundBuffer[i] );

            const uint32_t originalSize = static_cast<uint32_t>( wavData.size() - audioHeaderSize );

            ++channelCount;

            RWStreamBuf wavHeader( audioHeaderSize );
            wavHeader.putLE32( 0x46464952 ); // RIFF marker ("RIFF")
            wavHeader.putLE32( originalSize + 0x24 ); // Total size minus the size of this and previous fields
            wavHeader.putLE32( 0x45564157 ); // File type header ("WAVE")
            wavHeader.putLE32( 0x20746D66 ); // Format sub-chunk marker ("fmt ")
            wavHeader.putLE32( 0x10 ); // Size of the format sub-chunk
            wavHeader.putLE16( 0x01 ); // Audio format (1 for PCM)
            wavHeader.putLE16( channelsPerTrack[i] ); // Number of channels
            wavHeader.putLE32( audioRate[i] ); // Sample rate
            wavHeader.putLE32( audioRate[i] * audioBitDepth[i] * channelsPerTrack[i] / 8 ); // Byte rate
            wavHeader.putLE16( audioBitDepth[i] * channelsPerTrack[i] / 8 ); // Block align
            wavHeader.putLE16( audioBitDepth[i] ); // Bits per sample
            wavHeader.putLE32( 0x61746164 ); // Data sub-chunk marker ("data")
            wavHeader.putLE32( originalSize ); // Size of the data sub-chunk

            memcpy( wavData.data(), wavHeader.data(), audioHeaderSize );
        }
    }

    // Enable video reading.
    if ( const signed char returnValue = smk_enable_video( _videoFile.get(), 1 ); returnValue < 0 ) {
        ERROR_LOG( "smk_enable_video() failed with error code: " << static_cast<int>( returnValue ) )
    }

    if ( const signed char returnValue = smk_first( _videoFile.get() ); returnValue < 0 ) {
        ERROR_LOG( "smk_first() failed with error code: " << static_cast<int>( returnValue ) )
    }
}

void SMKVideoSequence::resetFrame()
{
    _currentFrameId = 0;
    _illustrationId = 0;
    if ( !_videoFile ) {
        return;
    }

    if ( const signed char returnValue = smk_first( _videoFile.get() ); returnValue < 0 ) {
        ERROR_LOG( "smk_first() failed with error code: " << static_cast<int>( returnValue ) )
    }
}

void SMKVideoSequence::getCurrentFrame( fheroes2::Image & image, const int32_t x, const int32_t y, int32_t & width, int32_t & height,
                                        std::vector<uint8_t> & palette ) const
{
    if ( ( !_videoFile && _illustrations.empty() ) || image.empty() || x < 0 || y < 0 || x >= image.width() || y >= image.height() || !image.singleLayer() ) {
        width = 0;
        height = 0;
        return;
    }

    const uint8_t * data = _videoFile ? smk_get_video( _videoFile.get() ) : _illustrations[_illustrationId].pixels.data();
    const uint8_t * paletteData = _videoFile ? smk_get_palette( _videoFile.get() ) : _reelPalette.data();

    width = _width;
    height = _height;

    assert( _heightScaleFactor == 1 || _heightScaleFactor == 2 );
    assert( ( _height % _heightScaleFactor ) == 0 );

    if ( image.width() == _width && image.height() == _height && x == 0 && y == 0 ) {
        const size_t size = static_cast<size_t>( _width ) * _height;

        if ( _heightScaleFactor == 2 ) {
            assert( ( height % _heightScaleFactor ) == 0 );

            const uint8_t * inY = data;
            uint8_t * outY = image.image();
            const uint8_t * outYEnd = outY + height * _width;

            for ( ; outY != outYEnd; outY += _heightScaleFactor * _width, inY += _width ) {
                std::copy( inY, inY + width, outY );
            }
        }
        else {
            std::copy( data, data + size, image.image() );
        }
    }
    else {
        if ( x + width > image.width() ) {
            width = image.width() - x;
        }
        if ( y + height > image.height() ) {
            height = image.height() - y;
        }

        const uint8_t * inY = data;

        const int32_t imageWidth = image.width();
        uint8_t * outY = image.image() + x + y * imageWidth;
        const uint8_t * outYEnd = outY + ( height / _heightScaleFactor ) * _heightScaleFactor * imageWidth;

        if ( _heightScaleFactor == 2 ) {
            assert( ( height % _heightScaleFactor ) == 0 );

            for ( ; outY != outYEnd; outY += _heightScaleFactor * imageWidth, inY += _width ) {
                std::copy( inY, inY + width, outY );
            }
        }
        else {
            for ( ; outY != outYEnd; outY += imageWidth, inY += _width ) {
                std::copy( inY, inY + width, outY );
            }
        }
    }

    palette.resize( 256 * 3 );
    memcpy( palette.data(), paletteData, 256 * 3 );

    // Dissolve between held illustrations within the original time budget. Portraits and
    // short animation keys must stay sharp. HRE1 shares the game's non-cycling palette.
    if ( _width >= 320 && _height >= 200 && _illustrationId + 1 < _illustrations.size() ) {
        const uint32_t start = _illustrationId == 0 ? 0 : _illustrations[_illustrationId - 1].endFrame;
        const uint32_t end = _illustrations[_illustrationId].endFrame;
        constexpr double transitionUs = 420000;
        const double remaining = ( end - _currentFrameId ) * _microsecondsPerFrame;
        if ( ( end - start ) * _microsecondsPerFrame >= 1600000 && remaining < transitionUs ) {
            const double t = 1 - remaining / transitionUs;
            const int weight = static_cast<int>( 256 * t * t * ( 3 - 2 * t ) );
            const uint8_t * next = _illustrations[_illustrationId + 1].pixels.data();
            for ( int32_t row = 0; row < height; ++row, next += _width ) {
                uint8_t * out = image.image() + ( y + row ) * image.width() + x;
                for ( int32_t col = 0; col < width; ++col ) {
                    if ( out[col] == next[col] ) {
                        continue;
                    }
                    const uint8_t * a = paletteData + 3 * out[col];
                    const uint8_t * b = paletteData + 3 * next[col];
                    const auto mix = [a, b, weight]( const int channel ) {
                        return static_cast<uint8_t>( ( a[channel] * ( 256 - weight ) + b[channel] * weight + 128 ) >> 8 );
                    };
                    out[col] = fheroes2::GetColorId( mix( 0 ), mix( 1 ), mix( 2 ) );
                }
            }
        }
    }
}

void SMKVideoSequence::skipFrame()
{
    if ( _currentFrameId >= _frameCount ) {
        return;
    }
    ++_currentFrameId;
    if ( _currentFrameId < _frameCount ) {
        if ( !_illustrations.empty() ) {
            if ( _currentFrameId >= _illustrations[_illustrationId].endFrame ) {
                ++_illustrationId;
            }
            return;
        }
        if ( const signed char returnValue = smk_next( _videoFile.get() ); returnValue < 0 ) {
            ERROR_LOG( "smk_next() failed with error code: " << static_cast<int>( returnValue ) )
        }
    }
}

std::vector<uint8_t> SMKVideoSequence::getCurrentPalette() const
{
    if ( !_videoFile ) {
        return _reelPalette;
    }
    const uint8_t * paletteData = smk_get_palette( _videoFile.get() );
    assert( paletteData != nullptr );

    return std::vector<uint8_t>( paletteData, paletteData + 256 * 3 );
}
